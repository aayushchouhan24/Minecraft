'use client';

import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface MetricPoint {
  timestamp: string;
  cpuPercent: number;
  ramUsedGb: number;
  tps: number;
}

export default function ServerMetricsChart({ data }: { data: MetricPoint[] }) {
  const chartData = data.map(d => ({
    time: new Date(d.timestamp).toLocaleTimeString(),
    cpu: d.cpuPercent,
    ram: d.ramUsedGb,
    tps: d.tps
  }));

  return (
    <div className="pixel-panel" style={{ height: '300px', display: 'flex', gap: '24px' }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <h3 className="pixel-subtitle" style={{ fontSize: 14, marginBottom: 16 }}>CPU & RAM Usage</h3>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#333" />
            <XAxis dataKey="time" stroke="#888" fontSize={12} tickFormatter={(v) => v.split(':')[1] + ':' + v.split(':')[2]} />
            <YAxis yAxisId="left" stroke="#888" fontSize={12} />
            <YAxis yAxisId="right" orientation="right" stroke="#888" fontSize={12} />
            <Tooltip 
              contentStyle={{ backgroundColor: 'var(--c-bg)', border: '4px solid var(--c-border)', fontFamily: 'var(--font-pixel)' }} 
            />
            <Line yAxisId="left" type="step" dataKey="cpu" name="CPU %" stroke="var(--c-red)" strokeWidth={2} dot={false} />
            <Line yAxisId="right" type="step" dataKey="ram" name="RAM GB" stroke="var(--c-blue)" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <h3 className="pixel-subtitle" style={{ fontSize: 14, marginBottom: 16 }}>TPS (Ticks Per Second)</h3>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#333" />
            <XAxis dataKey="time" stroke="#888" fontSize={12} tickFormatter={(v) => v.split(':')[1] + ':' + v.split(':')[2]} />
            <YAxis stroke="#888" fontSize={12} domain={[0, 20]} />
            <Tooltip 
              contentStyle={{ backgroundColor: 'var(--c-bg)', border: '4px solid var(--c-border)', fontFamily: 'var(--font-pixel)' }} 
            />
            <Line type="step" dataKey="tps" name="TPS" stroke="var(--c-green)" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
