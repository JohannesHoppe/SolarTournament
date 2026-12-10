import { describe } from 'vitest';
import { jobsBeginFairly, seededHands } from '../test/drillstart';

describe('every drill of the campaign’s jobs begins fairly (second share)', () => {
  seededHands();
  jobsBeginFairly(2);
});
