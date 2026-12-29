export function sprite(url, atlasW, atlasH, [x, y, w, h], scale) {
  return {
    width: `${w * scale}px`,
    height: `${h * scale}px`,
    backgroundImage: `url(${url})`,
    backgroundSize: `${atlasW * scale}px ${atlasH * scale}px`,
    backgroundPosition: `${-x * scale}px ${-y * scale}px`,
    // position: 'absolute',
    // top: '50%',
    // left: '50%',
    // transform: 'translate(-50%, -50%)',
    // backgroundRepeat: 'no-repeat',
  }
}
