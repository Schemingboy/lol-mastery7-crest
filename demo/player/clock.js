/** Unified playback clock supporting play, scrub/pause, and variable speed. */
export function createPlaybackClock({ getDuration, getNow }) {
  let rate = 1;
  let age = 0;
  let running = false;
  let startAge = 0;
  let startWall = 0;

  function currentAge() {
    return running ? Math.min(getDuration(), startAge + (getNow() - startWall) * rate) : age;
  }

  function playFrom(offset = 0) {
    age = Math.max(0, Math.min(getDuration(), offset));
    startAge = age;
    startWall = getNow();
    running = true;
    return startWall;
  }

  function pauseAt(offset) {
    running = false;
    age = Math.max(0, Math.min(getDuration(), offset));
    return age;
  }

  function setRate(nextRate) {
    age = currentAge();
    startAge = age;
    rate = nextRate;
    startWall = getNow();
    return { age, startWall };
  }

  function tick() {
    age = currentAge();
    const finished = running && age >= getDuration();
    if (finished) running = false;
    return { age, finished };
  }

  return {
    get age() {
      return currentAge();
    },
    get rate() {
      return rate;
    },
    get running() {
      return running;
    },
    get startAge() {
      return startAge;
    },
    get startWall() {
      return startWall;
    },
    playFrom,
    pauseAt,
    setRate,
    tick,
  };
}
