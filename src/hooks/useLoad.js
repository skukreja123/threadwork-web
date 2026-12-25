import { useEffect, useState } from 'react';

/** Loads data once with fn (a function returning a promise): [data, error, reload]. */
export default function useLoad(fn) {
  const [d, setD] = useState(null),
    [e, setE] = useState('');
  const run = () =>
    fn()
      .then(setD)
      .catch((x) => setE(x.message));
  useEffect(() => {
    run();
  }, []);
  return [d, e, run];
}
