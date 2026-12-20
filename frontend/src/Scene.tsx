import { useEffect, useRef } from "react";
import { Application, Assets, Sprite, Graphics } from "pixi.js";
export default function Scene({ weather }: { weather: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!;
    let disposed = false;
    const app = new Application();
    async function mount() {
      await app.init({ resizeTo: el, backgroundAlpha: 0, antialias: true });
      if (disposed) {
        app.destroy();
        return;
      }
      const texture = await Assets.load("/outpost.png");
      if (disposed) return;
      const bg = new Sprite(texture);
      const snow = new Graphics();
      app.stage.addChild(bg, snow);
      el.appendChild(app.canvas);
      const storm = weather === "Blizzard";
      const flakes = Array.from(
        { length: storm ? 750 : weather === "Clear cold" ? 30 : 190 },
        () => ({ x: Math.random(), y: Math.random(), z: Math.random() + 0.25 }),
      );
      app.ticker.maxFPS = 30;
      app.ticker.add((t) => {
        const { width: w, height: h } = app.screen;
        bg.scale.set(Math.max(w / texture.width, h / texture.height));
        bg.position.set(
          (w - bg.width) * (w < 700 ? 0.73 : 0.5),
          (h - bg.height) * 0.5,
        );
        snow.clear();
        for (const f of flakes) {
          f.x = (f.x + 1 - t.deltaMS * f.z * (storm ? 0.00055 : 0.000028)) % 1;
          f.y = (f.y + t.deltaMS * f.z * 0.00009) % 1;
          snow
            .circle(f.x * w, f.y * h, f.z * 1.6)
            .fill({ color: 0xe3f5ff, alpha: f.z * 0.45 });
        }
      });
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        app.render();
        app.stop();
        el.hidden = true;
      }
    }
    mount().catch(() => {
      el.hidden = true;
    });
    return () => {
      disposed = true;
      if (app.renderer) app.destroy(true);
    };
  }, [weather]);
  return <div className="scene" ref={host} aria-hidden />;
}
