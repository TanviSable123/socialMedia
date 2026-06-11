const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function createSeedData() {
  const now = new Date().toISOString();
  return {
    users: [
      {
        id: "u1",
        name: "Anaya Rao",
        username: "anaya",
        bio: "Frontend developer sharing product ideas, UI experiments, and small wins.",
        avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=160&q=80"
      },
      {
        id: "u2",
        name: "Rohan Mehta",
        username: "rohan",
        bio: "Backend tinkerer. Coffee, clean APIs, and weekend hikes.",
        avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=160&q=80"
      },
      {
        id: "u3",
        name: "Mira Kapoor",
        username: "mira",
        bio: "Design student collecting color palettes, sketches, and book notes.",
        avatar: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=160&q=80"
      }
    ],
    posts: [
      {
        id: "p1",
        userId: "u1",
        content: "Built a tiny dashboard prototype today. The best part was deleting half the UI and making the workflow faster.",
        createdAt: now
      },
      {
        id: "p2",
        userId: "u2",
        content: "Reminder: APIs feel nicer when errors are designed as carefully as success responses.",
        createdAt: now
      },
      {
        id: "p3",
        userId: "u3",
        content: "Trying a fresh palette: ink, coral, moss, and soft gray. It feels energetic without shouting.",
        createdAt: now
      }
    ],
    comments: [
      {
        id: "c1",
        postId: "p1",
        userId: "u3",
        text: "That is always the hard but satisfying part.",
        createdAt: now
      },
      {
        id: "c2",
        postId: "p2",
        userId: "u1",
        text: "Yes. Good error messages save everyone time.",
        createdAt: now
      }
    ],
    likes: [
      { userId: "u2", postId: "p1" },
      { userId: "u3", postId: "p1" },
      { userId: "u1", postId: "p2" }
    ],
    followers: [
      { followerId: "u1", followingId: "u2" },
      { followerId: "u2", followingId: "u1" },
      { followerId: "u3", followingId: "u1" }
    ]
  };
}

function ensureDatabase() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR);
  }

  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(createSeedData(), null, 2));
  }
}

function readDb() {
  ensureDatabase();
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

function writeDb(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function id(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

function publicUser(user, db, currentUserId) {
  const followersCount = db.followers.filter((follow) => follow.followingId === user.id).length;
  const followingCount = db.followers.filter((follow) => follow.followerId === user.id).length;
  const postCount = db.posts.filter((post) => post.userId === user.id).length;
  const isFollowing = db.followers.some(
    (follow) => follow.followerId === currentUserId && follow.followingId === user.id
  );

  return {
    ...user,
    followersCount,
    followingCount,
    postCount,
    isFollowing
  };
}

function enrichPost(post, db, currentUserId) {
  const author = db.users.find((user) => user.id === post.userId);
  const comments = db.comments
    .filter((comment) => comment.postId === post.id)
    .map((comment) => ({
      ...comment,
      author: db.users.find((user) => user.id === comment.userId)
    }))
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  return {
    ...post,
    author,
    comments,
    likeCount: db.likes.filter((like) => like.postId === post.id).length,
    isLiked: db.likes.some((like) => like.postId === post.id && like.userId === currentUserId)
  };
}

function getCurrentUserId(req, db) {
  const requested = req.header("x-user-id") || req.query.currentUserId;
  return db.users.some((user) => user.id === requested) ? requested : db.users[0].id;
}

function requireText(value, field, maxLength) {
  const clean = String(value || "").trim();
  if (!clean) {
    const error = new Error(`${field} is required.`);
    error.status = 400;
    throw error;
  }
  if (clean.length > maxLength) {
    const error = new Error(`${field} must be ${maxLength} characters or less.`);
    error.status = 400;
    throw error;
  }
  return clean;
}

app.get("/api/bootstrap", (req, res) => {
  const db = readDb();
  const currentUserId = getCurrentUserId(req, db);
  res.json({
    currentUser: publicUser(db.users.find((user) => user.id === currentUserId), db, currentUserId),
    users: db.users.map((user) => publicUser(user, db, currentUserId)),
    posts: db.posts
      .map((post) => enrichPost(post, db, currentUserId))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  });
});

app.get("/api/users/:id", (req, res) => {
  const db = readDb();
  const currentUserId = getCurrentUserId(req, db);
  const user = db.users.find((item) => item.id === req.params.id);

  if (!user) {
    return res.status(404).json({ message: "User not found." });
  }

  res.json({
    user: publicUser(user, db, currentUserId),
    posts: db.posts
      .filter((post) => post.userId === user.id)
      .map((post) => enrichPost(post, db, currentUserId))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  });
});

app.post("/api/posts", (req, res, next) => {
  try {
    const db = readDb();
    const currentUserId = getCurrentUserId(req, db);
    const post = {
      id: id("p"),
      userId: currentUserId,
      content: requireText(req.body.content, "Post content", 280),
      createdAt: new Date().toISOString()
    };

    db.posts.push(post);
    writeDb(db);
    res.status(201).json(enrichPost(post, db, currentUserId));
  } catch (error) {
    next(error);
  }
});

app.post("/api/posts/:id/like", (req, res) => {
  const db = readDb();
  const currentUserId = getCurrentUserId(req, db);
  const post = db.posts.find((item) => item.id === req.params.id);

  if (!post) {
    return res.status(404).json({ message: "Post not found." });
  }

  const likeIndex = db.likes.findIndex((like) => like.postId === post.id && like.userId === currentUserId);
  if (likeIndex >= 0) {
    db.likes.splice(likeIndex, 1);
  } else {
    db.likes.push({ postId: post.id, userId: currentUserId });
  }

  writeDb(db);
  res.json(enrichPost(post, db, currentUserId));
});

app.post("/api/posts/:id/comments", (req, res, next) => {
  try {
    const db = readDb();
    const currentUserId = getCurrentUserId(req, db);
    const post = db.posts.find((item) => item.id === req.params.id);

    if (!post) {
      return res.status(404).json({ message: "Post not found." });
    }

    const comment = {
      id: id("c"),
      postId: post.id,
      userId: currentUserId,
      text: requireText(req.body.text, "Comment", 160),
      createdAt: new Date().toISOString()
    };

    db.comments.push(comment);
    writeDb(db);
    res.status(201).json(enrichPost(post, db, currentUserId));
  } catch (error) {
    next(error);
  }
});

app.post("/api/users/:id/follow", (req, res) => {
  const db = readDb();
  const currentUserId = getCurrentUserId(req, db);
  const target = db.users.find((user) => user.id === req.params.id);

  if (!target) {
    return res.status(404).json({ message: "User not found." });
  }

  if (target.id === currentUserId) {
    return res.status(400).json({ message: "You cannot follow yourself." });
  }

  const followIndex = db.followers.findIndex(
    (follow) => follow.followerId === currentUserId && follow.followingId === target.id
  );

  if (followIndex >= 0) {
    db.followers.splice(followIndex, 1);
  } else {
    db.followers.push({ followerId: currentUserId, followingId: target.id });
  }

  writeDb(db);
  res.json({
    currentUser: publicUser(db.users.find((user) => user.id === currentUserId), db, currentUserId),
    user: publicUser(target, db, currentUserId),
    users: db.users.map((user) => publicUser(user, db, currentUserId))
  });
});

app.use((error, req, res, next) => {
  res.status(error.status || 500).json({ message: error.message || "Something went wrong." });
});

app.listen(PORT, () => {
  ensureDatabase();
  console.log(`Mini social media app running at http://localhost:${PORT}`);
});
