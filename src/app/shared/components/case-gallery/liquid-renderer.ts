// LiquidDrag de React Bits, adaptado a dos fotografías a cuadro completo.
const vertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
const fragment = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 fragColor;
uniform sampler2D imageA, imageB;
uniform float progress, velocity, pointerY, intensity;

float bell(float x) { return exp(-x * x); }

vec3 layer(sampler2D tex, vec2 p, float split) {
  vec2 dx = vec2(split, 0.0);
  return vec3(texture(tex, p - dx).r, texture(tex, p).g, texture(tex, p + dx).b);
}

void main() {
  float amount = intensity * smoothstep(0.0, 0.18, min(progress, 1.0 - progress));
  float speed = clamp(velocity, -3.0, 3.0);
  float y = uv.y - pointerY;
  float bow = bell(y * 3.45);
  float curl = cos(uv.y * 6.28 - 0.45) * 0.017;
  float edge = 1.125 - 1.25 * progress + amount * (curl + 0.035 * speed - 0.185 * tanh(speed * 0.62) * bow);
  float d = uv.x - edge;
  float w = 1.0 + 0.08 * sin(uv.y * 5.4 - progress * 4.0) - 0.16 * bow;
  float x = d / w;
  float lens = bell(x * (14.0 + 2.0 * bow));
  float band = bell(x * 6.2);
  vec2 p = uv;
  p.x += (x * 1.22 * lens - 0.004 * sin(x * 48.0) * band + 0.012 * speed * band) * amount;
  p.y += (y * 0.023 * lens + 0.013 * sin(uv.y * 7.5 + x * 21.0) * band) * amount;
  float split = (0.006 * lens + 0.0018 * band) * amount;
  float mixEdge = smoothstep(-0.014, 0.014, d);
  vec3 color = mix(layer(imageA, p, split), layer(imageB, p, split), mixEdge);
  float ridge = x + 0.023 * cos(uv.y * 6.28) + 0.008 + 0.008 * sin(uv.y * 14.0);
  float glint = smoothstep(-1.25, 1.25, speed);
  float gleam = 0.19 * bell(ridge * 63.0) + 0.095 * bell(ridge * 34.0);
  gleam += mix(0.23, 0.035, glint) * bell((ridge + 0.083) * 90.0);
  gleam += mix(0.052, 0.223, glint) * bell((ridge - 0.134) * 92.0);
  gleam += 0.075 * bell((ridge - 0.207) * 52.0) + 0.061 * bell((ridge + 0.174) * 44.0);
  color += amount * (gleam * (1.0 - color * 0.62) + 0.13 * band * (0.53 - color));
  float alpha = mix(texture(imageA, p).a, texture(imageB, p).a, mixEdge);
  fragColor = vec4(color * alpha, alpha);
}`;

/** Solo dos texturas, recortadas al tamaño visible de la galería. */
export function createLiquidRenderer(canvas: HTMLCanvasElement, fullscreen = false) {
  const gl = canvas.getContext('webgl2', { alpha: fullscreen, antialias: false, depth: false });
  if (!gl) return null;
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) {
      gl.deleteProgram(program);
      return null;
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  gl.uniform1f(gl.getUniformLocation(program, 'intensity'), fullscreen ? 0.55 : 1);
  const progress = gl.getUniformLocation(program, 'progress');
  const velocity = gl.getUniformLocation(program, 'velocity');
  const pointerY = gl.getUniformLocation(program, 'pointerY');
  const textures = ['imageA', 'imageB'].map((name, slot) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(gl.getUniformLocation(program, name), slot);
    return texture;
  });
  const buffer = document.createElement('canvas');
  const ctx = buffer.getContext('2d');

  return {
    prepare(images: HTMLImageElement[], padding = 0) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!ctx || !w || !h || gl.isContextLost() || textures.some((t) => !t)) return false;
      const dpr = Math.min(2, window.devicePixelRatio, Math.sqrt(2400000 / (w * h)));
      canvas.width = buffer.width = Math.round(w * dpr);
      canvas.height = buffer.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      try {
        images.forEach((img, slot) => {
          const sx = (w - 2 * padding) / img.naturalWidth;
          const sy = (h - 2 * padding) / img.naturalHeight;
          const scale = fullscreen ? Math.min(1, sx, sy) : Math.max(sx, sy);
          const width = img.naturalWidth * scale * buffer.width / w;
          const height = img.naturalHeight * scale * buffer.height / h;
          const [x, y] = fullscreen ? [0.5, 0.5] : getComputedStyle(img)
            .objectPosition.split(' ')
            .map((v) => parseFloat(v) / 100);
          ctx.clearRect(0, 0, buffer.width, buffer.height);
          ctx.drawImage(img, (buffer.width - width) * x, (buffer.height - height) * y, width, height);
          gl.activeTexture(gl.TEXTURE0 + slot);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
        });
        return gl.getError() === gl.NO_ERROR;
      } catch {
        // Si el servidor no permite usar una imagen como textura, mantener la foto HTML.
        return false;
      }
    },
    draw(t: number, speed: number, y: number) {
      gl.uniform1f(progress, t);
      gl.uniform1f(velocity, speed);
      gl.uniform1f(pointerY, y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      textures.forEach((texture) => gl.deleteTexture(texture));
      gl.deleteProgram(program);
    },
  };
}
