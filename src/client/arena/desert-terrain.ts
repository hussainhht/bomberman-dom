import { div,element,type ViewContext,type DeepReadonly } from 'Rel3c';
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
    className:context.derive(state=>`arena${pieces.value?` map-pieces map-pieces-${pieces.value}${grid?' map-pieces-grid':''}${read(state).columns===13&&read(state).rows===11?' map-pieces-native-frame':''}`:''}`),
    view:div({class:'terrain-layers'},
      div({class:'map-pieces-layer','aria-hidden':'true',style:{display:context.derive(()=>pieces.value?'block':'none')}},
        div({class:'map-pieces-border',style:{left:`${ARENA.originX}px`,top:`${ARENA.originY}px`,
          width:context.derive(()=>`${geometry.value.width}px`),height:context.derive(()=>`${geometry.value.height}px`)}}),
        div({class:'map-pieces-floor',style:{left:`${ARENA.originX+TILE_SIZE}px`,top:`${ARENA.originY+TILE_SIZE}px`,
          width:context.derive(()=>`${geometry.value.width-2*TILE_SIZE}px`),height:context.derive(()=>`${geometry.value.height-2*TILE_SIZE}px`)}}),
        div({class:'map-pieces-frame',style:{left:`${ARENA.originX}px`,top:`${ARENA.originY}px`,
          width:context.derive(()=>`${geometry.value.width}px`),height:context.derive(()=>`${geometry.value.height}px`)}}),
        context.keyed(wallCells,cell=>cell.id,cell=>element('img',{class:'map-piece',src:cell.derive(()=>cell.value.src),alt:'',draggable:false,
          style:{transform:cell.derive(()=>`translate(${ARENA.originX+cell.value.column*TILE_SIZE}px, ${ARENA.originY+cell.value.row*TILE_SIZE}px)`)}})),
        div({class:'map-pieces-grid-lines',style:{left:`${ARENA.originX}px`,top:`${ARENA.originY}px`,
          width:context.derive(()=>`${geometry.value.width}px`),height:context.derive(()=>`${geometry.value.height}px`)}}))),
  };
}
