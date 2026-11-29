// Metadata sprite jalan. Semua sheet: grid 4 × 2, frame 384 × 512, 8 fps.
// offsetX menengahkan kepala di setiap frame; offsetY menurunkan titik pijak ke y = 500.
// Dihitung otomatis dari kanal alfa PNG asli (lihat README).
(function () {
  'use strict';

  function sheet(image, offsets, idleFrame) {
    return {
      image: image,
      frameWidth: 384,
      frameHeight: 512,
      columns: 4,
      frameCount: 8,
      fps: 8,
      footY: 500,
      idleFrame: idleFrame,
      frames: offsets.map(pair => ({ offsetX: pair[0], offsetY: pair[1] }))
    };
  }

  window.WEDDING_ANIMATION_DATA = {
    male: sheet('img/guest-male-walk.webp',
      [[4.5, 8], [4, 8], [4, 9], [4, 11], [4, 6], [3.5, 6], [4, 8], [4, 7]], 2),
    female: sheet('img/guest-female-walk.webp',
      [[1, 12], [1, 11], [1, 11], [1, 24], [1, 11], [1, 11], [1, 11], [1, 25]], 2),
    groom: sheet('img/groom-walk.webp',
      [[-22.5, 29], [-15, 28], [-6.5, 29], [1.5, 38], [-19.5, 36], [-13.5, 35], [-5, 32], [1.5, 40]], 2),
    bride: sheet('img/bride-walk.webp',
      [[-12, 19], [-8, 18], [-3, 18], [0.5, 19], [-12.5, 18], [-9, 18], [-6, 18], [-1, 21]], 2)
  };
}());
