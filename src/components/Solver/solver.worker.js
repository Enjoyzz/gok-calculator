import { solve } from './solver';

self.onmessage = (e) => {
  const { kinds, blocked, topK } = e.data;
  self.postMessage(solve(kinds, blocked, topK));
};
