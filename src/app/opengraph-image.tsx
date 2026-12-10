import { ImageResponse } from 'next/og';

export const alt = 'WINNET: Play Your Numbers. Win Your Dreams.';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OgImage() {
  const balls = [7, 14, 21, 33, 42, 49];
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 80, background: '#0E1A35', backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.18) 1.5px, transparent 2px)', backgroundSize: '28px 28px', color: 'white' }}>
        <div style={{ fontSize: 40, color: '#D8B24A', fontWeight: 700 }}>winnet</div>
        <div style={{ fontSize: 76, fontWeight: 800, marginTop: 20, lineHeight: 1.05 }}>Play Your Numbers.</div>
        <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05 }}>Win Your Dreams.</div>
        <div style={{ display: 'flex', gap: 18, marginTop: 50 }}>
          {balls.map((n) => (
            <div key={n} style={{ width: 84, height: 84, borderRadius: 84, background: '#D8B24A', color: '#0E1A35', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34, fontWeight: 800 }}>{n}</div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
