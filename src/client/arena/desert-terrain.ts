import { div,element,span,type ViewContext,type DeepReadonly } from 'Rel3c';
import { ARENA,TILE_SIZE } from './geometry.js';
import { piecesPreview,selectMapPieces,createWallPieceSelector,wallsFromEntities,type TerrainInput } from './map-pieces.js';

/** Stable images owned by Rel3c for maps with standalone pieces (see map-pieces.ts). */
export function createDesertTerrain<S extends object>(context:ViewContext<S,any>,read:(state:DeepReadonly<S>)=>TerrainInput) {
  const piecesMap=piecesPreview();
  const selectWalls=createWallPieceSelector();
  const grid=typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('grid')==='1';
  const pieces=context.computed(state=>selectMapPieces(read(state).settingId,piecesMap));
  const geometry=context.computed(state=>{
    const {columns,rows}=read(state);
    return {width:columns*TILE_SIZE,height:rows*TILE_SIZE};
  });
  const wallCells=context.derive(state=>{
    const map=pieces.value;
    if(!map) return [];
    const input=read(state);
    return selectWalls(input.walls??wallsFromEntities(input.entities??[],input.columns,input.rows),map);
  });
  return {
    className:context.derive(state=>{
      const map=pieces.value;
      if(!map) return 'arena';
      const {columns,rows}=read(state);
      const frameClass=columns===13&&rows===11
        ? ' map-pieces-native-frame'
        : columns===rows&&(columns===11||columns===13||columns===15)
          ? ` map-pieces-native-frame map-pieces-frame-${columns}`
          : '';
      return `arena map-pieces map-pieces-${map}${grid?' map-pieces-grid':''}${frameClass}`;
    }),
    view:div({class:'terrain-layers'},
      div({class:'map-pieces-layer','aria-hidden':'true',style:{display:context.derive(()=>pieces.value?'block':'none')}},
        div({class:'map-pieces-border',style:{left:`${ARENA.originX}px`,top:`${ARENA.originY}px`,
          width:context.derive(()=>`${geometry.value.width}px`),height:context.derive(()=>`${geometry.value.height}px`)}}),
        div({class:'map-pieces-floor',style:{left:`${ARENA.originX+TILE_SIZE}px`,top:`${ARENA.originY+TILE_SIZE}px`,
          width:context.derive(()=>`${geometry.value.width-2*TILE_SIZE}px`),height:context.derive(()=>`${geometry.value.height-2*TILE_SIZE}px`)}}),
        div({class:'map-pieces-frame',style:{left:`${ARENA.originX}px`,top:`${ARENA.originY}px`,
          width:context.derive(()=>`${geometry.value.width}px`),height:context.derive(()=>`${geometry.value.height}px`)}}),
        // Scenery that moves on the ring and under the players. Only the original maps style it.
        div({class:'map-ambience',style:{left:`${ARENA.originX}px`,top:`${ARENA.originY}px`,
          width:context.derive(()=>`${geometry.value.width}px`),height:context.derive(()=>`${geometry.value.height}px`),
          '--map-rail':context.derive(()=>`${geometry.value.width-2*TILE_SIZE}px`)}},
          div({class:'map-rail map-rail-top'},span({class:'map-rail-load'})),
          div({class:'map-rail map-rail-bottom'},span({class:'map-rail-load'})),
          [0,1,2,3,4,5].map(index=>span({class:`map-drift map-drift-${index}`}))),
        context.keyed(wallCells,cell=>cell.id,cell=>element('img',{class:'map-piece',src:cell.derive(()=>cell.value.src),alt:'',draggable:false,
          style:{transform:cell.derive(()=>`translate(${ARENA.originX+cell.value.column*TILE_SIZE}px, ${ARENA.originY+cell.value.row*TILE_SIZE}px)`)}})),
        div({class:'map-pieces-grid-lines',style:{left:`${ARENA.originX}px`,top:`${ARENA.originY}px`,
          width:context.derive(()=>`${geometry.value.width}px`),height:context.derive(()=>`${geometry.value.height}px`)}}))),
  };
}
