import { View } from "./render";
// Nearest sampling preserves the authored pixel grid at any desktop resolution.
export async function display(host: HTMLElement, view: View) {
  const source = view.c.canvas;
  host.replaceChildren(source);
  try {
    const { Application, Texture, Sprite } = await import("pixi.js");
    const app = new Application();
    await app.init({
      width: source.width,
      height: source.height,
      antialias: false,
      autoStart: false,
      preference: "webgl",
    });
    let texture = Texture.from(source, true);
    texture.source.scaleMode = "nearest";
    const sprite = new Sprite(texture);
    app.stage.addChild(sprite);
    const render = () => {
      if (
        app.screen.width !== source.width ||
        app.screen.height !== source.height
      ) {
        app.renderer.resize(source.width, source.height);
        texture.destroy(true);
        texture = Texture.from(source, true);
        texture.source.scaleMode = "nearest";
        sprite.texture = texture;
      }
      texture.source.update();
      app.render();
    };
    render();
    host.replaceChildren(app.canvas);
    app.canvas.addEventListener("webglcontextlost", () =>
      host.replaceChildren(source),
    );
    return () => {
      if (!host.contains(source))
        try {
          render();
        } catch {
          host.replaceChildren(source);
        }
    };
  } catch {
    return () => {};
  }
}
