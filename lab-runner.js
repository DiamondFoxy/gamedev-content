let instance;
let worker;
let timeout;
const message = document.getElementById("message");
const defaults = {
  player: { speed: 130, jump: 390, size: 26, color: "#6c5ce7" },
  world: { gravity: 700, background: "#1e1e2e", ground: "#00cec9" },
};
const clamp = (value, min, max, base) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : base;
const color = (value, base) =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : base;

function render(settings) {
  const p = settings?.player ?? {};
  const w = settings?.world ?? {};
  const gravity = clamp(w.gravity, 50, 2000, defaults.world.gravity);
  const speed = clamp(p.speed, 20, 500, defaults.player.speed);
  const jump = clamp(p.jump, 40, 850, defaults.player.jump);
  const size = clamp(p.size, 10, 68, defaults.player.size);
  const tint = parseInt(color(p.color, defaults.player.color).slice(1), 16);
  const groundTint = parseInt(
    color(w.ground, defaults.world.ground).slice(1),
    16,
  );
  instance?.destroy(true);
  const host = document.createElement("div");
  document.getElementById("game").replaceChildren(host);
  let actor, keys, touchLeft, touchRight;
  // The external classic script loads Phaser before the runner.
  instance = new window.Phaser.Game({
    type: window.Phaser.CANVAS,
    autoFocus: false,
    width: 600,
    height: 280,
    parent: host,
    backgroundColor: color(w.background, defaults.world.background),
    physics: { default: "arcade", arcade: { gravity: { y: gravity } } },
    scene: {
      create() {
        const ground = this.add.rectangle(300, 258, 600, 38, groundTint);
        this.physics.add.existing(ground, true);
        actor = this.add.rectangle(120, 180, size, size, tint);
        this.physics.add.existing(actor);
        actor.body.setCollideWorldBounds(true);
        this.physics.add.collider(actor, ground);
        keys = this.input.keyboard.createCursorKeys();
        this.input.on("pointerdown", (pointer) => {
          touchLeft = pointer.x < 300;
          touchRight = !touchLeft;
          if (actor.body.blocked.down) actor.body.setVelocityY(-jump);
        });
        const clear = () => {
          touchLeft = false;
          touchRight = false;
        };
        this.input.on("pointerup", clear);
        this.input.on("pointerupoutside", clear);
      },
      update() {
        if (!actor) return;
        actor.body.setVelocityX(
          keys.left.isDown || touchLeft
            ? -speed
            : keys.right.isDown || touchRight
              ? speed
              : 0,
        );
        if (keys.up.isDown && actor.body.blocked.down)
          actor.body.setVelocityY(-jump);
      },
    },
  });
}
function run(code) {
  clearTimeout(timeout);
  worker?.terminate();
  const source =
    "const game = " +
    JSON.stringify(defaults) +
    ";\ntry {\n" +
    code +
    "\n; self.postMessage({game});\n} catch(err) { self.postMessage({error:String(err)}); }";
  const blob = URL.createObjectURL(
    new Blob([source], { type: "text/javascript" }),
  );
  const current = new Worker(blob);
  worker = current;
  const finish = () => {
    clearTimeout(timeout);
    current.terminate();
    URL.revokeObjectURL(blob);
  };
  current.onmessage = (event) => {
    finish();
    if (event.data?.error) {
      message.textContent = String(event.data.error).slice(0, 220);
      return;
    }
    message.textContent =
      "Click the canvas, then use ← → ↑. On touch, tap a side.";
    render(event.data?.game);
  };
  current.onerror = (event) => {
    finish();
    message.textContent = (event.message || "The script could not run.").slice(
      0,
      220,
    );
  };
  timeout = setTimeout(() => {
    finish();
    message.textContent = "The preview stopped a script that ran too long.";
  }, 1500);
}

window.addEventListener("message", (event) => {
  if (
    event.source !== window.parent ||
    event.data?.kind !== "game-preview" ||
    typeof event.data.code !== "string" ||
    event.data.code.length > 30000
  )
    return;
  run(event.data.code);
});
if (window.Phaser) {
  render(defaults);
  message.textContent =
    "Click the canvas, then use ← → ↑. On touch, tap a side.";
} else message.textContent = "The Phaser renderer could not load.";
