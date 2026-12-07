import test from 'node:test';
import assert from 'node:assert/strict';
import {entryPurposes,cardPurposes,setCardPurposes,migratePurposeTags,parsePurposeTags,mergePurposeTags} from './purpose-tags.js';

test('saving a second purpose merges tags without duplicates',()=>{
  assert.deepEqual(mergePurposeTags(['read'],['read','write']),['read','write']);
  assert.deepEqual(mergePurposeTags(['read','write'],['read']),['read','write']);
});

test('existing expressions inherit their source purpose while words stay untagged',()=>{
  const data={materials:[
    {category:'news',expressions:[{kind:'expression',quote:'in terms of + 명사'},{kind:'word',quote:'trend'}]},
    {category:'essays',expressions:[{kind:'expression',quote:'in terms of + 명사'}]},
    {category:'scripts',expressions:[{kind:'sentence',quote:'We can try.'}]}
  ],notes:{paper:[{type:'expression',quote:'finding'},{type:'word',quote:'finding'}]}};
  assert.equal(migratePurposeTags(data),4);
  assert.deepEqual(data.materials.map(item=>item.expressions.map(entry=>entry.purposes)),[[['read'],undefined],[['write']],[['speak']]]);
  assert.deepEqual(data.notes.paper.map(note=>note.purposes),[['read'],undefined]);
  assert.equal(migratePurposeTags(data),0);
});

test('a grouped card can have overlapping purposes and edit them together',()=>{
  const a={kind:'expression',purposes:['read']},b={kind:'expression',purposes:['write']};
  const card={type:'expressions',sources:[{item:{category:'news'},entry:a},{item:{category:'essays'},entry:b}]};
  assert.deepEqual(cardPurposes(card),['read','write']);
  assert.deepEqual(setCardPurposes(card,['speak','read','speak']),['read','speak']);
  assert.deepEqual(a.purposes,['read','speak']);assert.deepEqual(b.purposes,['read','speak']);
  assert.deepEqual(entryPurposes({purposes:[]},'news','expressions'),[]);
  assert.deepEqual(parsePurposeTags('to read, to write'),['read','write']);
  assert.equal(parsePurposeTags('to sing'),null);
});

test('old card-level English definitions are removed during migration',()=>{
  const data={materials:[{category:'news',expressions:[{kind:'expression',studyType:'expression',quote:'reduce waste',purposes:['read'],englishDefinition:'to create less waste'}]}],notes:{}};
  assert.equal(migratePurposeTags(data),1);
  assert.equal('englishDefinition' in data.materials[0].expressions[0],false);
});
