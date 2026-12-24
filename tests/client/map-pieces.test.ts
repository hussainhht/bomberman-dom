import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { deflateSync } from 'node:zlib';
import { combatEntityClass } from '../../src/client/arena/combat-fixture.js';
import { pieceVariant } from '../../src/client/arena/piece-variant.js';
import { MAP_PIECES,piecesPreview,selectMapPieces,wallPieces,piecesLayout } from '../../src/client/arena/map-pieces.js';
import { createMatch } from '../../src/game/match.js';
import { createApp } from 'Rel3c';
import { fixtureSchema,initialFixtureState } from '../../src/client/arena/state.js';
import { decodePng,checkPiece,type Image } from '../../scripts/check-map-pieces.js';

test('only inner walls get wall pieces; the outer ring is left to the border band',()=>{
  assert.deepEqual(wallPieces(['###','#.#','###'],'desert_rv'),[]);
  const pieces=wallPieces(['#####','#.#.#','#####'],'super_meth_lab');
  assert.deepEqual(pieces.map(p=>[p.column,p.row,p.src]),[[2,1,'/assets/arena/super_meth_lab/wall.png']]);
});
test('real match layouts have a full outer wall ring and every inner wall gets exactly one piece',()=>{
  const {walls}=createMatch({matchId:'pieces',roster:[],mapId:'desert_rv',seeds:{map:7}}).map;
  const last=walls.length-1,width=walls[0]!.length;
  assert.ok(walls.every((line,row)=>row===0||row===last?/^#+$/.test(line):line[0]==='#'&&line[width-1]==='#'));
  const pieces=wallPieces(walls,'desert_rv');
  assert.equal(pieces.length,walls.slice(1,-1).join('').split('').filter(v=>v==='#').length-2*(walls.length-2));
  assert.ok(pieces.every(p=>walls[p.row]![p.column]==='#'));
  assert.equal(new Set(pieces.map(p=>p.id)).size,pieces.length);
});
test('the original maps mix three looks that depend only on the cell',()=>{
  const {walls}=createMatch({matchId:'looks',roster:[],mapId:'laundry',seeds:{map:7}}).map;
  const pieces=wallPieces(walls,'laundry');
  assert.deepEqual([...new Set(pieces.map(p=>p.src.split('/').pop()))].sort(),['wall-2.png','wall-3.png','wall.png']);
  assert.deepEqual(wallPieces(walls,'laundry'),pieces);
  const looks=new Set(Array.from({length:169},(_,i)=>pieceVariant(i%13+1,Math.floor(i/13)+1)));
  assert.deepEqual([...looks].sort(),[0,1,2]);
  assert.equal(combatEntityClass({kind:'block',x:3.5,y:4.5}),`entity obstacle block look-${pieceVariant(3,4)}`);
});
test('pieces appear only in preview or once a map is marked live',()=>{
  assert.equal(piecesPreview('?fixture=arena&mapArt=super_meth_lab'),'super_meth_lab');
  assert.equal(piecesPreview('?fixture=arena&mapArt=car_wash'),'car_wash');
  assert.equal(piecesPreview('?fixture=arena&mapArt=junkyard'),'junkyard');
  assert.equal(piecesPreview('?mapArt=desert'),null);
  assert.equal(selectMapPieces('desert_rv',null),MAP_PIECES.desert_rv.live?'desert_rv':null);
  assert.equal(selectMapPieces('car_wash',null),MAP_PIECES.car_wash.live?'car_wash':null);
  assert.equal(selectMapPieces('junkyard',null),MAP_PIECES.junkyard.live?'junkyard':null);
  assert.equal(selectMapPieces('super_meth_lab','desert_rv'),'desert_rv');
  assert.equal(selectMapPieces('unknown',null),null);
});
test('preview layouts are seeded, deterministic and follow the real generator',()=>{
  assert.deepEqual(piecesLayout('desert_rv',3),piecesLayout('desert_rv',3));
  assert.notDeepEqual(piecesLayout('desert_rv',3),piecesLayout('desert_rv',4));
  const match=createMatch({matchId:'x',roster:[],mapId:'desert_rv',seeds:{map:3}});
  assert.equal(piecesLayout('desert_rv',3).filter(e=>e.kind==='block').length,Object.keys(match.blocks).length);
});
test('random layout action replaces walls and blocks, keeps players and rejects unknown maps',()=>{
  const app=createApp({initialState:initialFixtureState(),schema:fixtureSchema});
  app.actions.randomPiecesLayout('desert_rv');
  const entities=app.state.scene.entities;
  assert.deepEqual(entities.filter(e=>e.kind!=='player'),piecesLayout('desert_rv',1));
  assert.equal(entities.filter(e=>e.kind==='player').length,2);
  app.actions.randomPiecesLayout('desert_rv');
  assert.equal(app.state.piecesSeed,2);
  assert.throws(()=>app.actions.randomPiecesLayout('mars' as never));
});

function png(width:number,height:number,rgba:(x:number,y:number)=>number[]):Uint8Array {
  const raw=Buffer.alloc(height*(width*4+1));
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) raw.set(rgba(x,y),y*(width*4+1)+1+x*4);
  const chunk=(type:string,body:Buffer)=>{
    const head=Buffer.alloc(8);head.writeUInt32BE(body.length);head.write(type,4,'latin1');
    return Buffer.concat([head,body,Buffer.alloc(4)]);
  };
  const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(width);ihdr.writeUInt32BE(height,4);ihdr[8]=8;ihdr[9]=6;
  return Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]),chunk('IHDR',ihdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
const levels=(piece:'floor'|'wall'|'block'|'border',image:Image)=>checkPiece(piece,image).map(f=>f.level);

test('checker decodes PNGs and flags size, background and floor seams',()=>{
  const opaque=decodePng(png(128,128,()=>[200,150,90,255]));
  assert.equal(opaque.width,128);
  assert.deepEqual([...opaque.rgba.subarray(0,4)],[200,150,90,255]);
  assert.ok(!levels('floor',opaque).includes('fail'));
  assert.ok(levels('block',opaque).includes('fail'),'crate with no transparency');
  assert.ok(levels('wall',decodePng(png(160,128,()=>[0,0,0,0]))).includes('fail'),'not square');
  assert.ok(levels('wall',decodePng(png(64,64,()=>[0,0,0,0]))).includes('fail'),'too small');
  const seam=decodePng(png(128,128,x=>x<64?[0,0,0,255]:[255,255,255,255]));
  assert.ok(levels('floor',seam).includes('warn'));
  const holey=decodePng(png(128,128,x=>[0,0,0,x===5?0:255]));
  assert.ok(levels('floor',holey).includes('fail'));
  assert.ok(levels('border',holey).includes('fail'),'border texture must be opaque');
  assert.ok(!levels('border',opaque).includes('fail'));
});
test('the desert rock frame covers the ring and puts nothing solid on walkable cells',()=>{
  const frame=decodePng(readFileSync('public/assets/arena/desert_rv/border-frame.png'));
  const cell=frame.width/13;
  assert.equal(frame.height,11*cell);
  const alpha=(x:number,y:number)=>frame.rgba[(y*frame.width+x)*4+3]!;
  for(let y=cell;y<frame.height-cell;y++) for(let x=cell;x<frame.width-cell;x++) assert.ok(alpha(x,y)<160,`solid pixel at ${x},${y}`);
  assert.equal(alpha(4,frame.height>>1),255);
  assert.equal(alpha(frame.width>>1,4),255);
});
