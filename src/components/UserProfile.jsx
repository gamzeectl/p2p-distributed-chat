function UserProfile({ username, peerId, isConnected }) {
  return (
    <section className="user-profile">
      <h2>My Profile</h2>

      <div className="profile-avatar">
        {username ? username.charAt(0).toUpperCase() : "?"}
      </div>

      <h3>{username || "Guest"}</h3>

      <p>Peer ID: {peerId || "Not assigned"}</p>

      <span className={isConnected ? "online" : "offline"}>
        {isConnected ? "● Online" : "● Offline"}
      </span>
    </section>
  );
}

export default UserProfile;