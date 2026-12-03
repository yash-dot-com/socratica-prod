// A narrow strip mesh lets the outer edges flare without reversing the screenshot UVs.
const vertexShader = `#version 300 es
in vec2 uv;
out vec3 textureCoords;
uniform vec2 card;
uniform float center;
void main() {
    float x = center + (uv.x - .5) * card.x;
    float lens = smoothstep(.30, .61, abs(x));
    float stretch = 1.0 + .54 * lens * lens;
    float scaledV = (uv.y - .5) * stretch;
    float y = -scaledV * card.y;
    gl_Position = vec4(x * 2.0, y * 2.0, 0.0, 1.0);
    // Interpolate height and vertical position separately across the two triangles.
    textureCoords = vec3(uv.x, scaledV, stretch);
}`;

const fragmentShader = `#version 300 es
precision highp float;
uniform sampler2D photo;
uniform vec2 size;
uniform float radius;
in vec3 textureCoords;
out vec4 color;
void main() {
    vec2 imageUV = vec2(textureCoords.x, .5 + textureCoords.y / textureCoords.z);
    vec2 q = abs(imageUV - .5) * size - .5 * size + radius;
    float distance = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
    float coverage = 1.0 - smoothstep(-fwidth(distance), 0.0, distance);
    color = texture(photo, imageUV) * coverage;
}`;

export function createWarpRenderer(canvas: HTMLCanvasElement, images: HTMLImageElement[], aspect: number) {
	const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true })
	if (!gl) return null

	const program = gl.createProgram()
	const buffer = gl.createBuffer()
	const textures: WebGLTexture[] = []
	function dispose() {
		for (const texture of textures) gl!.deleteTexture(texture)
		gl!.deleteBuffer(buffer)
		gl!.useProgram(null)
		gl!.deleteProgram(program)
	}
	try {
		for (const [type, source] of [[gl.VERTEX_SHADER, vertexShader], [gl.FRAGMENT_SHADER, fragmentShader]] as const) {
			const shader = gl.createShader(type)!
			gl.shaderSource(shader, source)
			gl.compileShader(shader)
			gl.attachShader(program, shader)
			gl.deleteShader(shader)
		}
		gl.linkProgram(program)
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Warp shader unavailable')
		gl.useProgram(program)
		const vertices = []
		for (let i = 0; i <= 48; i++) vertices.push(i / 48, 0, i / 48, 1)
		gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW)
		const uv = gl.getAttribLocation(program, 'uv')
		gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0)
		gl.enableVertexAttribArray(uv)
		// Keep the link targets at full resolution. Only upload the pixels the reel can display.
		const upload = document.createElement('canvas')
		const context = upload.getContext('2d', { alpha: false })!
		upload.width = Math.min(images[0].naturalWidth, Math.max(768, Math.ceil(canvas.clientWidth * .72 * Math.min(Math.max(devicePixelRatio, 1.5), 2))))
		upload.height = Math.round(upload.width / aspect)
		context.fillStyle = getComputedStyle(images[0]).backgroundColor
		for (const image of images) {
			const texture = gl.createTexture()
			textures.push(texture)
			const scale = Math.min(upload.width / image.naturalWidth, upload.height / image.naturalHeight)
			const width = image.naturalWidth * scale
			const height = image.naturalHeight * scale
			context.fillRect(0, 0, upload.width, upload.height)
			context.drawImage(image, (upload.width - width) / 2, (upload.height - height) / 2, width, height)
			gl.bindTexture(gl.TEXTURE_2D, texture)
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, upload)
			gl.generateMipmap(gl.TEXTURE_2D)
		}
		upload.width = upload.height = 1
		const uniforms = Object.fromEntries(['center', 'card', 'size', 'radius'].map(key => [key, gl.getUniformLocation(program, key)]))
		return {
			dispose,
			resize(width: number, height: number) {
				const density = Math.min(devicePixelRatio, 1.75, 2400 / width)
				canvas.width = Math.max(1, Math.round(width * density))
				canvas.height = Math.max(1, Math.round(height * density))
				gl.viewport(0, 0, canvas.width, canvas.height)
			},
			clear() { gl.clear(gl.COLOR_BUFFER_BIT) },
			draw(index: number, x: number, width: number, height: number, stageWidth: number, stageHeight: number) {
				gl.uniform1f(uniforms.center, x / stageWidth)
				gl.uniform2f(uniforms.card, width / stageWidth, height / stageHeight)
				gl.uniform2f(uniforms.size, width, height)
				gl.uniform1f(uniforms.radius, Math.min(14, width * .025))
				gl.bindTexture(gl.TEXTURE_2D, textures[index])
				gl.drawArrays(gl.TRIANGLE_STRIP, 0, vertices.length / 2)
			},
		}
	} catch {
		dispose()
		return null
	}
}

