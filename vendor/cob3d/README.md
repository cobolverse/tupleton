# cob3d

A small 3D engine written in COBOL. The scene graph, the camera, the lights and every material are COBOL programs:
the scene runs on the CPU, and the materials run on the GPU, compiled as the page loads by
[cobgl](https://github.com/cobolverse/cobgl). It loads a real glTF model and lights it physically.

**See it: [cobolverse.github.io/cob3d](https://cobolverse.github.io/cob3d/)**, and
[race it against three.js](https://cobolverse.github.io/cob3d/compare.html).

![A lamp post at dusk on wet cobblestones, its lantern glowing, drawn by COBOL](docs/lantern.png)

*Drawn by the reference renderer: the same COBOL, run on a CPU. CI holds the GPU's picture to it.*

It isn't a port of three.js. It takes three.js's core ideas and writes them the way COBOL would:

| three.js | cob3d |
|---|---|
| `Object3D` and a scene graph | `01 SCENE` in [`SCENE.cpy`](cobol/SCENE.cpy): a table of nodes, each a move, a turn (a quaternion), a size and a sway. [`SCENE.cob`](cobol/SCENE.cob) walks it, parents first, and writes every node's matrix, a column to an `OCCURS` |
| `PerspectiveCamera`, `OrbitControls` | the `CAMERA` group in the same record: it eases toward where the page wants it, and SCENE makes the view and lens matrices |
| `PointLight`, `DirectionalLight` | the `LIGHT` table: a point light rides on a node, so the flame swings with the lamp, and wavers by two waves that never line up |
| `BufferGeometry` | tables loaded from the glTF file: `TRIANGLES`, `POSITIONS`, `NORMALS-IN`, `TANGENTS` and `UVS`, a thousand and twenty-four to a row. Their sizes are written into a copybook as the model loads, as a COBOL shop would generate one from a data dictionary |
| the vertex shader | [`MESH.cob`](cobol/MESH.cob): called three times for each triangle, it looks up the triangle, then the corner, then the corner's node |
| `MeshStandardMaterial` | [`LIT.cob`](cobol/LIT.cob), a `PROCEDURE DIVISION`: base colour, metal and roughness, a normal map and glow, each read by [`SAMPLE.cpy`](cobol/SAMPLE.cpy), one bilinear paragraph `COPY`d once for each texture, `REPLACING` its names |
| the lighting chunks | [`LIGHTING.cpy`](cobol/LIGHTING.cpy), the paragraphs every material `PERFORM`s: GGX, Smith and Schlick for each light, a sky and ground all round, and ACES film |
| a custom `ShaderMaterial` | [`COBBLES.cob`](cobol/COBBLES.cob): a material with no textures at all. Stones, mortar and puddles are worked out pixel by pixel, and lit by the same paragraphs |

The parts that aren't COBOL are the glue a browser needs: [`src/gltf.js`](src/gltf.js) reads the file and decodes its
textures, and [`src/cob3d.js`](src/cob3d.js) hands the tables to the GPU and SCENE's answers to the stage each frame.

## Use it

```js
import { createEngine, loadGLTF, orbit } from './cob3d/src/cob3d.js';

const engine = await createEngine(canvas);
const box = engine.show(await loadGLTF('model.glb'), {
  lights: [{ kind: 'point', at: [0, 5, 0], tint: [1, 0.7, 0.4], power: 300 }, { kind: 'sun', at: [-1, 2, 1], power: 0.5 }],
});
engine.camera({ lookAt: box.centre, distance: box.radius * 3, now: true });
engine.build();                     // compiles the COBOL for the GPU; a mistake throws with its file and line
orbit(canvas, engine);
requestAnimationFrame(function tick() { engine.frame(); requestAnimationFrame(tick); });
```

| | |
|---|---|
| `show(model, { nodes, lights })` | a model from `loadGLTF`. `nodes` is its node list, changed if you like: [`demo/lantern.js`](demo/lantern.js) adds a hook for the lamp to swing from |
| `node.sway` | `{ axis, degrees, seconds, phase }`: a turn that rises and falls with the clock, worked out in SCENE |
| `camera({ yaw, pitch, distance, lookAt, fov, drift, ease, now })` | where the camera wants to be. It eases there unless `now` |
| `build(extra)` | puts the sky, the ground and a pass for each material on the stage. `extra` is more [cobgl passes](https://github.com/cobolverse/cobgl#the-stage), such as your own COBOL material |
| `engine.L` | SCENE's `LINKAGE SECTION`, as cobgl's JavaScript target has it: the whole scene graph, to read or change |
| `engine.dials`, `engine.stage.turn(name, value)` | every `VALUE` with an 88 range, such as `EXPOSURE` or `WETNESS`, and a way to turn it without compiling |
| `createCore(sources)` | everything but the GPU, for tests and for the reference renderer |
| `createEngine(canvas, { direct, antialias, indexed, blend })` | `direct` (on) draws straight on the canvas, so `engine.stage.read()` has to come in the same task as the frame; `antialias` (off) smooths edges by multisampling; `indexed` (on) draws from the model's list of corners. Off, MESH is called three times a triangle, which SwiftShader runs faster for very dense meshes; `blend` (off) reads a texture seen small from two of its smaller copies and blends them, as three.js does, where off reads the nearest one |

A material of your own is a pixel program that `COPY`s `SHADING`, `LIGHTS` and `AMBIENT`, fills in `SHADE-NORMAL`,
`ALBEDO`, `METALNESS`, `ROUGHNESS`, `OCCLUSION` and `GLOW`, `PERFORM`s `LIGHT-THE-SURFACE` and `COPY`s `LIGHTING`
at the end. `COBBLES.cob` is one.

It reads glTF 2.0 (`.glb`, or `.gltf` with its textures in the file), triangles only, one set of texture
coordinates, and the metal-roughness material with its base colour, metal-roughness, normal and emissive textures. It
doesn't yet do skins, morph targets, animations from the file, a separate occlusion texture, transparency or shadows.

## How do we know it's right?

The same COBOL is compiled twice: for the GPU, and by cobgl's JavaScript target for the CPU.
[`test/reference.mjs`](test/reference.mjs) is a small rasterizer that draws a frame with the CPU programs, a triangle at a
time, with a depth buffer, the vertex program called for every corner and the pixel program for every pixel. CI draws
the lantern both ways in Chrome and holds the GPU's picture to the reference: on the last run, 95% of the pixels were the
same to the last bit, and the mean difference was 0.0003.

[`test/engine.test.mjs`](test/engine.test.mjs) holds SCENE to plain JavaScript matrices: a node where its parents put it,
normals turned by the inverse, turned, the camera looking where it says, and a light riding on its node.

```sh
npm test                       # Node only
sh site/build.sh _site && npm install --no-save playwright-core@1 && node site/check.mjs _site   # Chrome
```

## How fast is it?

[The bench](https://cobolverse.github.io/cob3d/bench/) says where the time goes. Eight scenes each weigh one part of a
frame: the lantern; an empty frame; every pixel lit by one light, then four; four textures near and far; a sphere of
262,144 triangles; and 64 boxes with a material each. Each is built for cob3d and for three.js from the same triangles
and texels, and run one engine at a time in a fresh WebGL context. It keeps the frame time waited for, the GPU's own
time where the browser gives it, frames back to back and the JavaScript in each frame, as medians with 95% intervals,
and exports JSON to hold one machine's results against another's. [The race](https://cobolverse.github.io/cob3d/compare.html)
is the lantern alone, at 1280 by 720.

CI has no graphics card, so its numbers come from SwiftShader, Chrome's software GPU. Each build runs the bench, puts the
table in its summary and on the bench page, and fails if a scene's cob3d ÷ three.js gets clearly worse than
[`bench/baseline.json`](bench/baseline.json). On December 26, 2026, at 640 by 360 on SwiftShader, before and after the
speedups in this repository and [cobgl#15](https://github.com/cobolverse/cobgl/pull/15):

| Scene | cob3d ÷ three.js, before | after |
|---|---|---|
| The lantern | 3.26× | 0.92× |
| An empty frame | 17.1× | 1.33× |
| Every pixel, one light | 2.93× | 0.87× |
| Every pixel, four lights | 2.35× | 0.77× |
| Every pixel, four textures | 1.04× | 0.76× |
| Textures, far away | 1.01× | 0.78× |
| Many vertices | 3.18× | 1.86× |
| Many draws | 5.45× | 1.39× |

The race, at 1280 by 720, went from 39.1 ms against three.js's 10.6 ms to 8.2 ms against 9.2 ms. What made the
difference: textures that are bytes go to the GPU as bytes; a model is drawn from its list of corners, so a shared corner
is worked out once; materials whose textures are the same size share one GPU program; a texture the model doesn't have
isn't read; MESH and LIGHTING read each row of a table once; the stage changes only the GL state that differs from the
pass before; the frame is drawn straight on the canvas; and the demo no longer asks its canvas for an antialiased
context before the engine does, which had made cob3d draw the race 4× multisampled.

A software GPU is not a graphics card, and the two engines don't slow down by the same amount on one: on SwiftShader,
reading a texture in COBOL costs about what the GPU's own filtering costs, and on a graphics card it costs more. Run the
bench on yours and keep the JSON; the bench page holds it against CI's.

### On a graphics card

[`bench/results/rtx5080.json`](bench/results/rtx5080.json) is a run on an RTX 5080 (Edge on Windows, at 1280 by 720,
of commit 208cb9f, before the mipmaps below), and it is on the bench page as a set to compare with. On a card that fast,
every scene's frame takes 0.2 to 0.5 ms for both engines, and that is mostly the wait for the GPU to hand back a pixel,
not drawing. So the frame time can make cob3d look 2 or 3 times slower when the work differs by microseconds. The GPU's
own timer says what each engine's draw cost:

| Scene | cob3d GPU time | three.js | cob3d ÷ three.js |
|---|---|---|---|
| The lantern | 23.0 µs | 8.6 µs | 2.67× |
| An empty frame | 8.0 µs | 2.6 µs | 3.1× |
| Every pixel, one light | 19.3 µs | 16.4 µs | 1.18× |
| Every pixel, four lights | 30.8 µs | 29.0 µs | 1.06× |
| Every pixel, four textures | 33.4 µs | 24.3 µs | 1.38× |
| Textures, far away | 82.6 µs | 22.6 µs | 3.65× |
| Many vertices | 27.4 µs | 55.5 µs | 0.49× |
| Many draws | 23.3 µs | 16.0 µs | 1.45× |

Lighting costs about the same as three.js's, and the big sphere is quicker. The gap is in textures, and most of all in
textures seen small, which cob3d read at full size. The empty frame's gap is about 5 µs.

So each texture now keeps its smaller copies, a half, a quarter and so on, beside it in its table, and LIT reads the copy
whose texels are nearest a pixel apart (`cobol/MIPS.cpy`). That is the same number of reads, from a small table that
stays in the GPU's cache. With `blend` on, it reads two copies and blends them, as three.js does; on SwiftShader that
doubles the texture time (four textures went to 1.43× three.js), so it is off unless asked for. On SwiftShader the
one-copy reads cost a little arithmetic: four textures, near and far, went from 0.76× to 0.83×. What they save on a
graphics card needs a run on one. To load a fast card, set Load
on the bench to 32 or 128: each sample then draws that many frames and divides.

CI's baseline stays SwiftShader's, because CI has no graphics card, and a baseline only means something against runs
on the same machine.

## Credits

The Lantern model is by Microsoft, [CC0](https://creativecommons.org/publicdomain/zero/1.0/), from the
[Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Lantern).
three.js (r188, in `vendor/three`, for the race only) is MIT licensed, and so are its authors' loaders. The fonts are
IBM Plex and Unbounded, under the SIL Open Font License (in `demo/fonts`).
