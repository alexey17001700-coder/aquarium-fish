/* recorder.js — запись canvas в WebM через MediaRecorder + captureStream.
   Никаких библиотек. Только стандартные браузерные API. */
(function (global) {
  "use strict";

  var CANDIDATES = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm"
  ];

  function pickMime() {
    if (typeof MediaRecorder === "undefined") return null;
    if (typeof MediaRecorder.isTypeSupported !== "function") return "";
    for (var i = 0; i < CANDIDATES.length; i++) {
      if (MediaRecorder.isTypeSupported(CANDIDATES[i])) return CANDIDATES[i];
    }
    return "";
  }

  function CanvasRecorder(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.fps = opts.fps || 60;
    this.bitrate = opts.bitrate || 8000000;
    this.chunks = [];
    this.blob = null;
    this._rec = null;
  }

  CanvasRecorder.prototype.pickMime = pickMime;

  CanvasRecorder.prototype.record = function (seconds, onDone) {
    var self = this;

    if (!CanvasRecorder.isSupported() || !this.canvas.captureStream) {
      if (onDone) onDone(null, "MediaRecorder / captureStream не поддерживается");
      return;
    }

    var stream;
    try {
      stream = this.canvas.captureStream(this.fps);
    } catch (e) {
      if (onDone) onDone(null, "captureStream: " + String(e));
      return;
    }

    var mime = pickMime();
    var options = { videoBitsPerSecond: this.bitrate };
    if (mime) options.mimeType = mime;

    var rec;
    try {
      rec = new MediaRecorder(stream, options);
    } catch (e2) {
      try {
        rec = new MediaRecorder(stream);
      } catch (e3) {
        if (onDone) onDone(null, "MediaRecorder: " + String(e3));
        return;
      }
    }

    this.chunks = [];

    rec.ondataavailable = function (ev) {
      if (ev.data && ev.data.size > 0) self.chunks.push(ev.data);
    };

    rec.onstop = function () {
      var type = (rec.mimeType || mime || "video/webm");
      try {
        self.blob = new Blob(self.chunks, { type: type });
      } catch (e) {
        if (onDone) onDone(null, "Blob: " + String(e));
        return;
      }
      /* отпускаем поток — иначе камера/канвас остаётся «занятой» */
      try {
        var tracks = stream.getTracks();
        for (var i = 0; i < tracks.length; i++) tracks[i].stop();
      } catch (e2) { /* noop */ }

      if (onDone) onDone(self.blob, null);
    };

    rec.onerror = function (ev) {
      if (onDone) onDone(null, "recorder error: " + (ev && ev.error ? ev.error.name : "unknown"));
    };

    this._rec = rec;
    rec.start(100);

    setTimeout(function () {
      try { rec.stop(); } catch (e) { /* уже остановлен */ }
    }, Math.max(1, seconds) * 1000);
  };

  CanvasRecorder.prototype.abort = function () {
    if (this._rec && this._rec.state !== "inactive") {
      try { this._rec.stop(); } catch (e) { /* noop */ }
    }
  };

  CanvasRecorder.isSupported = function () {
    return typeof global.MediaRecorder !== "undefined" &&
           typeof HTMLCanvasElement !== "undefined" &&
           typeof HTMLCanvasElement.prototype.captureStream === "function";
  };

  global.CanvasRecorder = CanvasRecorder;
})(window);