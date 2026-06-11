const state = {
  currentUserId: localStorage.getItem("currentUserId") || "u1",
  currentUser: null,
  users: [],
  posts: [],
  profileFilter: null
};

const elements = {
  userSelect: document.querySelector("#current-user"),
  activeProfile: document.querySelector("#active-profile"),
  peopleList: document.querySelector("#people-list"),
  postForm: document.querySelector("#post-form"),
  postContent: document.querySelector("#post-content"),
  postCount: document.querySelector("#post-count"),
  posts: document.querySelector("#posts"),
  feedTitle: document.querySelector("#feed-title"),
  showFeed: document.querySelector("#show-feed"),
  postTemplate: document.querySelector("#post-template")
};

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-user-id": state.currentUserId,
      ...(options.headers || {})
    }
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "Request failed.");
  }
  return data;
}

function timeAgo(dateString) {
  const seconds = Math.max(1, Math.floor((Date.now() - new Date(dateString).getTime()) / 1000));
  const units = [
    ["year", 31536000],
    ["month", 2592000],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60]
  ];
  const match = units.find(([, value]) => seconds >= value);
  if (!match) return "just now";
  const count = Math.floor(seconds / match[1]);
  return `${count} ${match[0]}${count === 1 ? "" : "s"} ago`;
}

function userById(id) {
  return state.users.find((user) => user.id === id);
}

function renderUserOption(user) {
  const option = document.createElement("option");
  option.value = user.id;
  option.textContent = `${user.name} (@${user.username})`;
  option.selected = user.id === state.currentUserId;
  return option;
}

function renderProfile() {
  const user = state.currentUser;
  elements.activeProfile.innerHTML = `
    <div class="profile-head">
      <img class="avatar" src="${user.avatar}" alt="${user.name}" />
      <div>
        <h2>${user.name}</h2>
        <div class="handle">@${user.username}</div>
      </div>
    </div>
    <p>${user.bio}</p>
    <div class="profile-stats">
      <div class="stat"><strong>${user.postCount}</strong><span>Posts</span></div>
      <div class="stat"><strong>${user.followersCount}</strong><span>Followers</span></div>
      <div class="stat"><strong>${user.followingCount}</strong><span>Following</span></div>
    </div>
  `;
}

function renderPeople() {
  elements.peopleList.replaceChildren(
    ...state.users.map((user) => {
      const person = document.createElement("article");
      person.className = "person";
      const isCurrent = user.id === state.currentUserId;
      person.innerHTML = `
        <img class="avatar" src="${user.avatar}" alt="${user.name}" />
        <div class="person-main">
          <h3>${user.name}</h3>
          <div class="handle">@${user.username}</div>
        </div>
        <button type="button" ${isCurrent ? "disabled" : ""}>${isCurrent ? "You" : user.isFollowing ? "Following" : "Follow"}</button>
      `;

      person.querySelector(".person-main").addEventListener("click", () => showProfile(user.id));
      const button = person.querySelector("button");
      if (user.isFollowing) button.classList.add("following");
      if (!isCurrent) button.addEventListener("click", () => toggleFollow(user.id));
      return person;
    })
  );
}

function renderAuthor(user, createdAt) {
  return `
    <div class="author-row">
      <img class="avatar" src="${user.avatar}" alt="${user.name}" />
      <div>
        <h3>${user.name}</h3>
        <div class="meta">@${user.username} · ${timeAgo(createdAt)}</div>
      </div>
    </div>
  `;
}

function renderComments(container, comments) {
  if (!comments.length) {
    container.innerHTML = "";
    return;
  }

  container.replaceChildren(
    ...comments.map((comment) => {
      const item = document.createElement("div");
      item.className = "comment";
      item.innerHTML = `
        <img class="avatar" src="${comment.author.avatar}" alt="${comment.author.name}" />
        <div>
          <strong>${comment.author.name}</strong>
          <p>${comment.text}</p>
        </div>
      `;
      return item;
    })
  );
}

function renderPosts() {
  const visiblePosts = state.profileFilter
    ? state.posts.filter((post) => post.userId === state.profileFilter)
    : state.posts;

  elements.feedTitle.textContent = state.profileFilter
    ? `${userById(state.profileFilter).name}'s Posts`
    : "Latest Posts";
  elements.showFeed.hidden = !state.profileFilter;

  if (!visiblePosts.length) {
    elements.posts.innerHTML = '<div class="empty">No posts yet.</div>';
    return;
  }

  elements.posts.replaceChildren(
    ...visiblePosts.map((post) => {
      const node = elements.postTemplate.content.firstElementChild.cloneNode(true);
      node.querySelector(".post-author").innerHTML = renderAuthor(post.author, post.createdAt);
      node.querySelector(".post-content").textContent = post.content;

      const likeButton = node.querySelector(".like-button");
      likeButton.textContent = `${post.isLiked ? "Liked" : "Like"} · ${post.likeCount}`;
      likeButton.classList.toggle("active", post.isLiked);
      likeButton.addEventListener("click", () => toggleLike(post.id));

      node.querySelector(".comment-count").textContent = `${post.comments.length} comment${post.comments.length === 1 ? "" : "s"}`;
      renderComments(node.querySelector(".comments"), post.comments);

      const form = node.querySelector(".comment-form");
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        addComment(post.id, form.querySelector("input").value);
      });

      return node;
    })
  );
}

function render() {
  elements.userSelect.replaceChildren(...state.users.map(renderUserOption));
  renderProfile();
  renderPeople();
  renderPosts();
}

async function load() {
  const data = await api(`/api/bootstrap?currentUserId=${state.currentUserId}`);
  state.currentUser = data.currentUser;
  state.users = data.users;
  state.posts = data.posts;
  render();
}

async function showProfile(userId) {
  state.profileFilter = userId;
  renderPosts();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function toggleFollow(userId) {
  const data = await api(`/api/users/${userId}/follow`, { method: "POST" });
  state.currentUser = data.currentUser;
  state.users = data.users;
  render();
}

async function toggleLike(postId) {
  const updated = await api(`/api/posts/${postId}/like`, { method: "POST" });
  state.posts = state.posts.map((post) => (post.id === updated.id ? updated : post));
  renderPosts();
}

async function addComment(postId, text) {
  const updated = await api(`/api/posts/${postId}/comments`, {
    method: "POST",
    body: JSON.stringify({ text })
  });
  state.posts = state.posts.map((post) => (post.id === updated.id ? updated : post));
  renderPosts();
}

elements.postForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const post = await api("/api/posts", {
    method: "POST",
    body: JSON.stringify({ content: elements.postContent.value })
  });
  state.posts = [post, ...state.posts];
  state.currentUser.postCount += 1;
  state.users = state.users.map((user) =>
    user.id === state.currentUserId ? { ...user, postCount: user.postCount + 1 } : user
  );
  elements.postContent.value = "";
  elements.postCount.textContent = "0/280";
  state.profileFilter = null;
  render();
});

elements.postContent.addEventListener("input", () => {
  elements.postCount.textContent = `${elements.postContent.value.length}/280`;
});

elements.userSelect.addEventListener("change", async (event) => {
  state.currentUserId = event.target.value;
  localStorage.setItem("currentUserId", state.currentUserId);
  state.profileFilter = null;
  await load();
});

elements.showFeed.addEventListener("click", () => {
  state.profileFilter = null;
  renderPosts();
});

load().catch((error) => {
  elements.posts.innerHTML = `<div class="empty">${error.message}</div>`;
});
