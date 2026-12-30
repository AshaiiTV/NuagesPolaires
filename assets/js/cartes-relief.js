/* Nuages Polaires. Terrain orthographique de l'atlas, sans bibliothèque distante. */
(() => {
  'use strict';
  const clamp = v => Math.max(0, Math.min(1, v));
  const squared = v => v * v;

  // Hauteurs artistiques en coordonnées du dessin. Les sommets, la terrasse de
  // la ville et la faille ont des profils distincts. La bordure reste immobile.
  function height(x, y) {
    const mound = (u, v, w, h) => Math.exp(-squared((x-u)/w)-squared((y-v)/h));
    const rim = clamp(Math.min(x,1-x,y,1-y)*14);
    const river = .548 + .024*Math.sin(35*(y-.74));
    const plateau = .46 * (1 - clamp((Math.hypot((x-.207)/.17,(y-.369)/.171)-.8)*3));
    const crags = .64*mound(.24,.09,.121,.156) + .64*mound(.868,.15,.13,.19)
      + .53*mound(.85,.51,.092,.146) + .27*mound(.065,.14,.088,.094);
    const gorge = clamp((y-.64)*11) * (.28*mound(.55,.78,.28,.21)
      - .62*mound(river,.865,.029+.05*(y-.65),.23));
    const trees = .52*mound(.595,.382,.063,.078) + .13*mound(.576,.48,.225,.21);
    const spire = .42*mound(.219,.244,.034,.099);
    return rim * (crags + plateau + gorge + trees + spire - .12);
  }

  // (u,v,z) shares the same orthographic projection as the HTML markers.
  function surface(canvas, image) {
    const gl = canvas.getContext('webgl', { alpha:false, depth:false, antialias:false,
      powerPreference:'low-power', preserveDrawingBuffer:false });
    if (!gl) return null;
    const program = gl.createProgram();
    function shader(type, source) {
      const item = gl.createShader(type);
      gl.shaderSource(item, source);
      gl.compileShader(item);
      if (!gl.getShaderParameter(item, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(item));
      gl.attachShader(program, item);
      gl.deleteShader(item);
    }
    shader(gl.VERTEX_SHADER, [
      'attribute vec3 vertex;',
      'uniform vec2 offset, size, slope;',
      'varying vec2 uv;',
      'void main(){',
      ' uv=vertex.xy;',
      ' vec2 p=offset+uv*size+vertex.z*slope;',
      ' gl_Position=vec4(p.x*2.-1.,1.-2.*p.y,0.,1.);',
      '}'
    ].join('\n'));
    shader(gl.FRAGMENT_SHADER, [
      'precision mediump float;',
      'uniform sampler2D paint;',
      'varying vec2 uv;',
      'void main(){ gl_FragColor=texture2D(paint,uv); }'
    ].join('\n'));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const verts = [], faces = [], nx=176, ny=100;
    for (let j=0; j<=ny; j++) for (let i=0; i<=nx; i++) {
      const x=i/nx, y=j/ny, n=j*(nx+1)+i;
      verts.push(x,y,height(x,y));
      if (i<nx && j<ny) faces.push(n,n+1,n+nx+1,n+1,n+nx+2,n+nx+1);
    }
    function buffer(type, data) {
      const b=gl.createBuffer();
      gl.bindBuffer(type,b);
      gl.bufferData(type,data,gl.STATIC_DRAW);
    }
    buffer(gl.ARRAY_BUFFER,new Float32Array(verts));
    buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(faces));
    const loc=gl.getAttribLocation(program,'vertex');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc,3,gl.FLOAT,false,0,0);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    const offset=gl.getUniformLocation(program,'offset');
    const size=gl.getUniformLocation(program,'size');
    const slope=gl.getUniformLocation(program,'slope');
    return ({w,h,left,top,width,height:hm,dx,dy}) => {
      const dpr=Math.min(devicePixelRatio || 1, 2, Math.sqrt(3200000/(w*h)));
      const cw=Math.round(w*dpr), ch=Math.round(h*dpr);
      if (canvas.width!==cw || canvas.height!==ch) {
        canvas.width=cw; canvas.height=ch; gl.viewport(0,0,cw,ch);
      }
      gl.uniform2f(offset,left/w,top/h);
      gl.uniform2f(size,width/w,hm/h);
      gl.uniform2f(slope,dx/w,dy/h);
      gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_SHORT,0);
    };
  }
  window.NPRelief = { height, surface };
})();
