function NetworkActivity({ activities = [] }) {
  return (
    <section className="network-activity">
      <h2>Network Activity</h2>

      <div className="activity-list">
        {activities.length === 0 ? (
          <p className="empty-state">
            No network activity yet.
          </p>
        ) : (
          activities.map((activity) => (
            <div
              key={activity.id}
              className={`activity-item ${activity.type}`}
            >
              <span className="activity-time">
                {new Date(activity.timestamp).toLocaleTimeString()}
              </span>

              <span className="activity-text">
                {activity.description}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export default NetworkActivity;