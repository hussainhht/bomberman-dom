const byId = (id) => document.getElementById(id);
const world = byId('world');
const viewport = byId('viewport');
const status = byId('status');
const doorButton = byId('door');
const boardButton = byId('board');
const departButton = byId('depart');
const resetButton = byId('reset');
const buttons = [doorButton, boardButton, departButton, resetButton];
for (const button of buttons) button.disabled = true;

const publicRoot = new URL('../../../../../public/assets/Bombing_Bad_Lobby_Asset_Pack/public/', location.href);
const rvPosition = [542, 166];
const actorHomes = [[191, 250], [293, 280], [407, 209], [510, 289]];
const coats = ['#607949', '#c78a42', '#69838c', '#a74c40'];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function position(el, x, y, depth) {
  Object.assign(el.style, {left: x + 'px', top: y + 'px', zIndex: depth});
}

function actor(parent, x, y, coat) {
  const el = document.createElement('span');
  el.className = 'actor';
  el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--coat', coat);
  el.append(document.createElement('i'));
  position(el, x, y, Math.round(y));
  parent.append(el);
  return el;
}

async function start() {
  const response = await fetch(new URL('assets/lobby/manifest.json', publicRoot));
  if (!response.ok) throw new Error('Manifest request failed (' + response.status + ')');
  const manifest = await response.json();
  const entries = new Map(manifest.assets.map((entry) => [entry.id, entry]));
  const geometry = manifest.rv;
  function art(id, parent, anchor, z) {
    const entry = entries.get(id);
    if (!entry) throw new Error('Missing manifest entry for ' + id);
    const el = new Image(...entry.displayCssPx);
    el.className = 'art';
    el.alt = '';
    el.src = new URL(entry.path, publicRoot);
    if (anchor) {
      const [dx, dy] = entry.visualAnchorCssPx;
      position(el, anchor[0] - dx, anchor[1] - dy, z ?? Math.round(anchor[1]));
    }
    parent.append(el);
    return el;
  }

  const ground = byId('ground');
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < 18; x++) {
      let tile;
      if (x >= 11) {
        tile = y === 3 || y === 7 ? 'parking-safety-stripe' : y > 3 && y < 7 ? 'parking-pavement' : 'exterior-dark';
      } else if (y === 0 || (y === 1 && x > 5)) {
        tile = 'kitchen-service';
      } else if (y === 9) {
        tile = 'floor-transition';
      } else if (x === 0 || y === 2) {
        tile = (x + y) % 3 === 0 ? 'red-accent' : 'mustard-decorative';
      } else {
        const n = (x * 53 + y * 23 + x * y * 11) % 17;
        tile = n === 0 ? 'cream-worn' : n < 5 ? 'cream-alternate' : 'cream-main';
      }
      const img = art(tile, ground);
      img.className = '';
    }
  }

  for (let i = 1; i < 10; i++) art('interior-straight', world, [i * 44, 45], 44);
  art('corner-nw', world, [0, 45], 44);
  art('corner-ne', world, [484, 45], 44);
  for (let i = 1; i < 9; i++) art('side-section', world, [10, i * 44], 46);
  for (let i = 0; i < 10; i++) art('front-section', world, [i * 44, 438], 438);
  for (let i = 11; i < 18; i++) art('exterior-boundary', world, [i * 44, 45], 44);

  const props = [
    ['restaurant-sign',96,60],['wall-clock',169,51],['menu-board',353,56],
    ['wall-poster',226,50],['order-here-sign',260,72],['kitchen-ventilation',422,50],
    ['service-counter',312,126],['counter-corner',426,136],['food-pickup-counter',193,123],
    ['pos-terminal',289,93],['soda-dispenser',404,102],['condiment-station',204,104],
    ['booth-red',73,189],['booth-yellow',73,305],['corner-seating',412,379],
    ['dining-large',275,222],['dining-small',185,345],['chair-orange',222,212],
    ['chair-red',323,226],['chair-red',153,342],['chair-orange',213,357],
    ['trash-bin',455,172],['potted-plant',38,389],['potted-plant',447,391],
    ['entrance-doorway',482,261],['food-tray',180,109],
    ['wall-grille',451,53],['industrial-light',125,92],
  ];
  art('entrance-mat', world, [471, 281], 1);
  for (const [id, x, y] of props) art(id, world, [x, y]);
  for (const [label,x,y,w] of [['LOS POLLOS<br>HERMANOS',82,24,54],['ORDER HERE',230,54,49]]) {
    const el = document.createElement('span');
    el.className = 'sign-label';
    el.innerHTML = label;
    el.style.width = w + 'px';
    position(el,x,y,150);
    world.append(el);
  }

  const actors = actorHomes.map(([x, y], i) => actor(world, x, y, coats[i]));
  const rv = document.createElement('div');
  rv.className = 'rv';
  position(rv, ...rvPosition, rvPosition[1] + geometry.vehicleGroundAnchorCssPx[1]);
  world.append(rv);

  art('ground-shadow',rv);
  const body = art('body',rv);
  const closed = art('rv-closed',rv);
  const portal = document.createElement('div');
  portal.className = 'portal';
  const [left,top,right,bottom] = geometry.portalClipCssPx;
  portal.style.clipPath = 'inset(' + [top, geometry.frameCssPx[0]-right, geometry.frameCssPx[1]-bottom, left].map(n=>n+'px').join(' ') + ')';
  rv.append(portal);
  const openLeaf = art('door-open',rv);
  const sill = art('foreground-occlusion',rv);
  let open = false, boarded = false, busy = false, departed = false;

  function refresh() {
    closed.hidden = open;
    body.hidden = !open;
    openLeaf.hidden = !open;
    sill.hidden = !open;
    portal.hidden = !open;
    doorButton.textContent = open ? 'Close door' : 'Open door';
    doorButton.disabled = busy || departed;
    boardButton.disabled = busy || departed || boarded;
    departButton.disabled = busy || departed;
    resetButton.disabled = busy;
  }

  async function animate(el, frames, duration) {
    if (reduceMotion) return;
    await el.animate(frames, {duration, easing:'ease-in-out'}).finished;
  }

  doorButton.onclick = () => {
    open = !open;
    status.textContent = open ? 'Door open' : 'Door closed';
    refresh();
  };
  boardButton.onclick = async () => {
    busy = true;
    open = true;
    status.textContent = 'Boarding marker…';
    refresh();
    const marker = actors[3];
    const [homeX,homeY] = actorHomes[3];
    const [doorX,doorY] = geometry.doorThresholdCssPx;
    const [approachX,approachY] = geometry.approachVisualCssPx;
    const [endX,endY] = geometry.cabinEndCssPx;
    const walk = (x,y) => 'translate(calc(-50% + ' + (rvPosition[0]+x-homeX) + 'px), calc(-100% + ' + (rvPosition[1]+y-homeY) + 'px))';
    await animate(marker,[{transform:'translate(-50%,-100%)'},{transform:walk(approachX,approachY)},{transform:walk(doorX,doorY)}],870);
    marker.hidden = true;
    const inside = actor(portal,doorX,doorY,coats[3]);
    await animate(inside,[{transform:'translate(-50%,-100%)',opacity:1},
      {transform:'translate(calc(-50% + ' + (endX-doorX) + 'px), calc(-100% + ' + (endY-doorY) + 'px))',opacity:0}],580);
    inside.remove();
    boarded = true;
    busy = false;
    status.textContent = 'Marker inside';
    refresh();
  };
  departButton.onclick = async () => {
    busy = true;
    open = false;
    status.textContent = 'RV departing…';
    refresh();
    await animate(rv,[{transform:'translateX(0)'},{transform:'translateX(310px)'}],1250);
    rv.hidden = true;
    departed = true;
    busy = false;
    status.textContent = 'RV departed';
    refresh();
  };
  resetButton.onclick = () => {
    rv.hidden = false;
    actors[3].hidden = false;
    open = boarded = departed = false;
    status.textContent = 'Ready';
    refresh();
  };

  new ResizeObserver(() => {
    world.style.transform = 'scale(' + Math.min(viewport.clientWidth/792, viewport.clientHeight/440) + ')';
  }).observe(viewport);
  await Promise.all([...world.querySelectorAll('img')].map(img => img.decode()));
  status.textContent = 'Ready';
  refresh();
}

start().catch((error) => {
  status.textContent = error.message;
  console.error(error);
});
