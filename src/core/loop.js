// Fixed-timestep game loop: update() runs at a steady rate, render() every frame.
export class Loop {
  constructor(update, render, hz = 60) {
    this.update = update;
    this.render = render;
    this.step = 1 / hz;
    this.acc = 0;
    this.last = 0;
    this.running = false;
    this._frame = this._frame.bind(this);
  }
  start() {
    if (this.running) return;
    this.running = true;
    this.last = this._lastFrame = performance.now();
    requestAnimationFrame(this._frame);
    // Hidden tabs get no animation frames and throttled timers; a worker timer
    // keeps the simulation going (needed when hosting online).
    if (this.keepAlive && !this._worker) {
      const src = 'setInterval(() => postMessage(0), 33)';
      this._worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      this._worker.onmessage = () => {
        if (!this.running || (!document.hidden && performance.now() - this._lastFrame < 250)) return; // frames stalled (hidden / covered window)
        const now = performance.now();
        this.acc += Math.min(1, (now - this.last) / 1000); this.last = now;
        while (this.acc >= this.step) { this.update(this.step); this.acc -= this.step; }
      };
    }
  }
  stop() { this.running = false; this._worker?.terminate(); this._worker = null; }
  _frame(now) {
    if (!this.running) return;
    this._lastFrame = performance.now();
    this.acc += Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    while (this.acc >= this.step) {
      this.update(this.step);
      this.acc -= this.step;
    }
    this.render(this.acc / this.step);
    requestAnimationFrame(this._frame);
  }
}
