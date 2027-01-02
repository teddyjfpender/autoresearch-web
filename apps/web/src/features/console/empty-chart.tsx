/** The frame a station's chart will have. It carries no scale, because nothing has set one. */
export function EmptyChart({ metric, task }: { metric: string; task: string }) {
  return (
    <figure className="series">
      <figcaption>{metric}</figcaption>
      <div className="time-chart" data-empty>
        <div className="plot">
          <div>
            <b>Nothing measured yet.</b>
            <small>First experiment</small>
            <p>{task}</p>
          </div>
        </div>
        <div className="time-axis">Versions over time</div>
      </div>
    </figure>
  )
}
