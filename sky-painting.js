(() => {
  const vertexSource = `#version 300 es
out vec2 tex;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  tex = vec2(corner.x, 1. - corner.y);
  gl_Position = vec4(corner * 2. - 1., 0., 1.);
}`;

  const fragmentSource = `#version 300 es
precision highp float;
in vec2 tex;
out vec4 rgba;
uniform sampler2D dayMap;
uniform sampler2D nightMap;
// RGB = sky, windows, garden lamps. RG = bloom, bounce light.
uniform sampler2D areaMap;
uniform sampler2D lightMap;
uniform sampler2D windMap;
uniform vec2 art;
uniform vec2 offset;
uniform vec2 region;
uniform float night;
uniform float sec;
uniform float mobile;
uniform vec3 signal;
float pulse(float x) { return exp(-x*x); }
float curve(float lo, float hi, float v) {return smoothstep(lo, hi, v);}
float gust(vec2 p) {
  float n = texture(windMap, p*.00390625).r;
  n += .42*texture(windMap, (p*2.18+7.6)*.00390625).r;
  n += .18*texture(windMap, (p*4.55+12.)*.00390625).r;
  n += .09*texture(windMap, (p*9.4+26.)*.00390625).r;
  return n*.592;
}
void main() {
  vec2 uv = offset+tex*region;
  vec2 pt = uv*art;
  vec3 sun = texture(dayMap, uv).rgb;
  vec3 moon = texture(nightMap, uv).rgb;
  vec3 areas = texture(areaMap, uv).rgb;
  vec2 light = texture(lightMap, uv).rg;
  float sky = areas.r;
  float horizon = mix(.55, .614, mobile);
  float altitude = clamp(uv.y/horizon, 0., 1.);
  float roofHeight = mix(.16, .528, mobile);
  float floorHeight = mix(.715, .72, mobile);
  float high = clamp((uv.y-roofHeight)/(floorHeight-roofHeight), 0., 1.);
  float gold = pulse((night-.35)/.23)*curve(0., .19, night)*(1.-curve(.69, 1., night));
  float skySet = curve(.0, .69, night-altitude*.189);
  float hillSet = curve(.03, .73, night-.14*(1.-high)-.06*(1.-uv.x));
  float dark = mix(hillSet, skySet, sky);
  float horizonLight = pulse((altitude-1.)/.39);
  float sunlight = gold*clamp(.74+.5*altitude-.19*uv.x, .4, 1.);
  vec3 dusk = vec3(1.122, .748, .547)*sun+vec3(.077, .018, .032);
  vec3 litSky = mix(sun, dusk, sunlight);
  litSky += sky*vec3(.055, .018, .13)*gold*(1.-altitude);
  // A separate exposure for every group of paper screens and garden lights.
  float rooms = areas.g;
  float gardens = areas.b;
  float bloom = light.r;
  float spill = light.g;
  float source = clamp((moon.r-moon.b+.008)*2.95, 0., 1.);
  float mask = clamp(max(max(rooms, gardens), max(spill*.94, bloom*1.73)), 0., 1.);
  float warm = clamp(mask+source*(1.-sky)*.96, 0., 1.);
  float along = (.40*uv.x+.6*high);
  float cluster = .5+.5*sin(floor(pt.x/113.)*3.17+floor(pt.y/81.)*.93);
  float ignition = .35+.402*along+.069*cluster;
  float on = curve(ignition, ignition+.112, night);
  float lightwave = sin(sec*2.03+pt.x*.051+floor(pt.y/88.)*1.81)*.066+sin(sec*3.25+pt.x*.11+uv.y*3.8)*.026;
  float local = curve(ignition-.09, ignition+.065, night)*(1.-curve(ignition+.095, ignition+.246, night));
  float relay = signal.z*sin(3.14159265*signal.z)*pulse((distance(pt, signal.xy)-signal.z*440.)/91.);
  float fire = on*(1.+lightwave)+.13*local+.55*relay;
  vec3 cold = moon*vec3(.155, .235, .456)+vec3(.009, .011, .019);
  vec3 unlit = mix(moon, cold, warm);
  vec3 palace = mix(litSky, unlit, dark);
  palace += warm*(moon-cold)*fire*curve(.25, .65, night);
  palace += vec3(.155, .075, .024)*local*bloom;
  vec3 col = palace;
  col += vec3(.275, .112, .055)*sky*horizonLight*gold*(1.-uv.x*.75);
  float gleam = gold*pulse((uv.y-(roofHeight+.143+night*.12))/.052);
  col += gleam*vec3(.115, .056, .015)*(1.-sky)*curve(.55, 1., sun.r);
  // Wind runs through a near and a far bank at different speeds.
  vec2 shift = vec2(sin(sec*.15)*.45, cos(sec*.29)*.34);
  vec2 layer = pt+shift*vec2(11., 6.);
  float fh = mix(550., 1218., mobile);
  float l0 = pulse((layer.y-fh-sin(layer.x*.009)*26.)/112.);
  float l1 = pulse((layer.y-fh-mix(291., 270., mobile)-sin(layer.x*.005+2.6)*48.)/128.);
  float l2 = pulse((layer.y-fh-mix(463., 526., mobile)-sin(layer.x*.006)*62.)/172.);
  float clearRoof = 1.-.86*curve(.46, .60, uv.x)*(1.-curve(.45, .88, high));
  if (l0+l1+l2>.012) {
    float n0 = gust((layer+vec2(-sec*21., sec*2.))/vec2(171., 56.));
    float n1 = gust((layer+vec2(-sec*43.+shift.x*12., sec*3.7+shift.y*11.))/vec2(183., 77.)+n0*.77);
    float n2 = gust((layer+vec2(-sec*59.+shift.x*23., sec*5.+shift.y*12.))/vec2(239., 102.)+n1*.84);
    float haze = l0*curve(.38, .74, n0)*.4*clearRoof+l1*curve(.37, .81, n1)*.32+l2*curve(.4, .87, n2)*.47;
    vec3 vapor = mix(vec3(1., .965, .92), vec3(.39, .515, .706), dark);
    vapor = mix(vapor, vec3(1., .654, .47), gold*.29);
    col = mix(col, vapor, haze*(1.-warm*.78)*(.92-.24*night));
  }
  // Sun paths visible in the openings to the west. Cloud density changes their reach.
  if (night<.77) {
    vec2 g = vec2((pt.x+pt.y*.86+sec*23.)*.0065, sec*.11+5.);
    float scatter = curve(.26, .82, gust(g));
    float shaft = pow(max(0., scatter), 2.)*(1.-curve(.28, .72, night))*pulse((uv.x-.45)/.29)*curve(.0, .35, uv.y)*(1.-curve(.55, .85, uv.y));
    col += vec3(.103, .073, .04)*shaft;
  }
  rgba = vec4(clamp(col, 0., 1.), 1.);
}`;

  // A single triangle shades the entire sky. Both exposures, the light masks
  // and the canvas figures use the same rectangle in original painting pixels.
  window.createSkyPainting = function createSkyPainting(canvas) {
    const context =
      location.protocol !== "file:" &&
      canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
        depth: false,
        powerPreference: "low-power",
      });
    if (!context) return createFlatPainting(canvas);
    try {
      return createLighting(context);
    } catch (error) {
      // An existing WebGL context cannot switch to 2D. Keep the CSS painting
      // in place until a fresh canvas has painted the first fallback frame.
      console.warn("Palace lighting unavailable", error);
      const replacement = canvas.cloneNode();
      canvas.replaceWith(replacement);
      return createFlatPainting(replacement);
    }
  };

  function createFlatPainting(canvas) {
    const brush = canvas.getContext("2d", { alpha: false });
    let images;
    let lastExposure;
    return {
      canvas,
      accelerated: false,
      install(paintings) {
        images = paintings;
      },
      layout({ scale, dpr, x, y }) {
        const zoom = dpr * scale;
        brush.setTransform(zoom, 0, 0, zoom, x * zoom, y * zoom);
        lastExposure = null;
      },
      draw({ night }) {
        if (night === lastExposure) return;
        lastExposure = night;
        brush.globalAlpha = 1;
        brush.drawImage(images[0], 0, 0);
        if (night > 0) {
          brush.globalAlpha = night;
          brush.drawImage(images[1], 0, 0);
        }
      },
    };
  }

  function lightingProgram(gl) {
    const program = gl.createProgram();
    function attach(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, vertexSource);
    attach(gl.FRAGMENT_SHADER, fragmentSource);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program));
    }
    gl.useProgram(program);
    return program;
  }

  function installSampler(gl, program, name, unit) {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
    const wrap = name === "windMap" ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return texture;
  }

  function createLighting(gl) {
    const program = lightingProgram(gl);
    const uniforms = ["art", "offset", "region", "night", "sec", "mobile", "signal"];
    const slots = Object.fromEntries(uniforms.map((name) => [name, gl.getUniformLocation(program, name)]));
    const samplers = ["dayMap", "nightMap", "areaMap", "lightMap", "windMap"];
    const textures = samplers.map((name, unit) => installSampler(gl, program, name, unit));

    // A repeatable noise tile keeps the cloud banks continuous across resizes.
    let seed = 33191;
    const wind = new Uint8Array(256 * 256);
    for (let index = 0; index < wind.length; index++) {
      seed = (seed * 16807) % 2147483647;
      wind[index] = (seed / 2147483647) * 256;
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, wind);
    return {
      canvas: gl.canvas,
      accelerated: true,
      install(images) {
        images.forEach((image, unit) => {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, textures[unit]);
          gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, unit < 2 ? gl.BROWSER_DEFAULT_WEBGL : gl.NONE);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        });
      },
      layout({ w, h, phone, x, y, vw, vh }) {
        gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
        gl.uniform2f(slots.art, w, h);
        gl.uniform1f(slots.mobile, Number(phone));
        gl.uniform2f(slots.offset, -x / w, -y / h);
        gl.uniform2f(slots.region, vw / w, vh / h);
      },
      draw({ night, time, wave, view }) {
        gl.uniform1f(slots.night, night);
        gl.uniform1f(slots.sec, time);
        gl.uniform3f(slots.signal, view.w * (view.phone ? 0.61 : 0.56), view.h * (view.phone ? 0.69 : 0.64), wave);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  }
})();
