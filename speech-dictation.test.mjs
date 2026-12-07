import test from 'node:test';
import assert from 'node:assert/strict';
import {recognitionTranscript} from './speech-dictation.js';

test('dictation appends multiple final sentences and shows current interim text',()=>{
  const results=[{isFinal:true,0:{transcript:'The first sentence.'}},{isFinal:true,0:{transcript:'The second sentence.'}},{isFinal:false,0:{transcript:'And one more'}}];
  assert.deepEqual(recognitionTranscript('Already written.',results),{
    finalText:'Already written. The first sentence. The second sentence.',
    displayText:'Already written. The first sentence. The second sentence. And one more'
  });
  results[2][0].transcript='And one more sentence.';
  assert.equal(recognitionTranscript('Already written.',results).displayText,'Already written. The first sentence. The second sentence. And one more sentence.');
});

test('a restarted recognition session keeps earlier final sentences',()=>{
  const first=recognitionTranscript('',[{isFinal:true,0:{transcript:'One sentence.'}}]);
  const next=recognitionTranscript(first.finalText,[{isFinal:true,0:{transcript:'Another sentence.'}}]);
  assert.equal(next.displayText,'One sentence. Another sentence.');
});
