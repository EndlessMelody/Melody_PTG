import { useId } from 'react';
export type ChartRow = { label: string; values: number[] };
export default function StudioChart({
  title,
  rows,
  series,
}: {
  title: string;
  rows: ChartRow[];
  series: { label: string; color: string }[];
}) {
  const id = useId();
  const values = rows.flatMap((r) => r.values);
  const min = Math.min(0, ...values),
    max = Math.max(1, ...values),
    span = max - min;
  const x = (i: number) => 40 + (i * 660) / Math.max(1, rows.length - 1),
    y = (v: number) => 190 - ((v - min) / span) * 155;
  return (
    <div className="studio-chart">
      <svg viewBox="0 0 740 230" role="img" aria-labelledby={id}>
        <title id={id}>{title}</title>
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1="40" x2="700" y1={35 + t * 155} y2={35 + t * 155} stroke="#a6b0c325" />
            <text x="36" y={39 + t * 155} textAnchor="end" fill="#a6b0c3" fontSize="10">
              {new Intl.NumberFormat('vi', { notation: 'compact' }).format(max - t * span)}
            </text>
          </g>
        ))}
        {series.map((s, index) => (
          <g key={s.label}>
            <polyline
              points={rows.map((r, i) => `${x(i)},${y(r.values[index] || 0)}`).join(' ')}
              fill="none"
              stroke={s.color}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            {rows.map((r, i) => (
              <circle key={i} cx={x(i)} cy={y(r.values[index] || 0)} r="3" fill={s.color}>
                <title>
                  {r.label}: {new Intl.NumberFormat('vi').format(r.values[index] || 0)} · {s.label}
                </title>
              </circle>
            ))}
          </g>
        ))}
        {rows.map((r, i) =>
          i === 0 || i === rows.length - 1 || i === Math.floor(rows.length / 2) ? (
            <text key={i} x={x(i)} y="215" fill="#a6b0c3" fontSize="10" textAnchor="middle">
              {r.label}
            </text>
          ) : null,
        )}
      </svg>
      <div className="studio-chart-legend">
        {series.map((s) => (
          <span key={s.label}>
            <i style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
      <details>
        <summary>Xem bảng số liệu biểu đồ</summary>
        <div className="p-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Thời điểm</th>
                {series.map((s) => (
                  <th key={s.label}>{s.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{r.label}</td>
                  {r.values.map((v, j) => (
                    <td key={j}>{new Intl.NumberFormat('vi').format(v)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
