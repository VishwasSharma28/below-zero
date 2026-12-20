import {
  useEffect,
  useRef,
  useMemo,
  useState,
  Component,
  type ReactNode,
} from "react";
import { Application, extend, useApplication, useTick } from "@pixi/react";
import { Assets, Sprite, Graphics, Texture } from "pixi.js";

extend({ Sprite, Graphics });
type Props = { weather: string };

class SceneBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Outpost({ weather }: Props) {
  const { app } = useApplication();
  const [texture, setTexture] = useState<Texture>();
  const bg = useRef<Sprite>(null);
  const snow = useRef<Graphics>(null);
  const storm = weather === "Blizzard";
  const flakes = useMemo(
    () =>
      Array.from(
        { length: storm ? 750 : weather === "Clear cold" ? 30 : 190 },
        () => ({ x: Math.random(), y: Math.random(), z: Math.random() + 0.25 }),
      ),
    [weather, storm],
  );
  useEffect(() => {
    let mounted = true;
    Assets.load<Texture>("/outpost.png")
      .then((t) => {
        if (mounted) setTexture(t);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);
  useTick((t) => {
    const { width: w, height: h } = app.screen;
    if (bg.current && texture) {
      const b = bg.current;
      b.scale.set(Math.max(w / texture.width, h / texture.height));
      b.position.set(
        (w - b.width) * (w < 700 ? 0.73 : 0.5),
        (h - b.height) * 0.5,
      );
    }
    const particles = snow.current;
    if (!particles) return;
    particles.clear();
    for (const f of flakes) {
      f.x = (f.x + 1 - t.deltaMS * f.z * (storm ? 0.00055 : 0.000028)) % 1;
      f.y = (f.y + t.deltaMS * f.z * 0.00009) % 1;
      particles
        .circle(f.x * w, f.y * h, f.z * 1.6)
        .fill({ color: 0xe3f5ff, alpha: f.z * 0.45 });
    }
  });
  return (
    <>
      {texture && <pixiSprite texture={texture} ref={bg} />}
      <pixiGraphics ref={snow} draw={() => {}} />
    </>
  );
}
export default function Scene(props: Props) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  return (
    <SceneBoundary>
      <div className="scene" aria-hidden>
        <Application
          resizeTo={window}
          backgroundAlpha={0}
          antialias
          onInit={(app) => {
            app.ticker.maxFPS = 30;
          }}
        >
          <Outpost {...props} />
        </Application>
      </div>
    </SceneBoundary>
  );
}
