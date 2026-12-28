// 山林的記憶 章節與文化解說資料
window.DEMO_DATA = {
  version: '0.1-prototype',
  storageKey: 'seediq-demo-proto-v1',
  // 首頁與地圖共用的環境音（循環）
  ambient: { id: 'A00', src: 'assets/audio/a00_forest.mp3', title: '森林' },

  chapters: [
    {
      id: 'CH01',
      no: '01',
      title: '呼喚之谷',
      scene: 'valley',
      next: 'CH02',
      tracks: [
        { id: 'A01', src: 'assets/audio/a01_birds.mp3', kind: 'nature', title: '山谷鳥鳴', end: 30,
          hint: '望向群山，聽見山谷。', culture: null },
        { id: 'A11', src: 'assets/audio/a11_obale.mp3', kind: 'culture', title: 'obale 呼喊',
          hint: '聽聽人聲如何彼此呼應。', culture: 'T03' },
        { id: 'A12', src: 'assets/audio/a12_lubu_qawqaw.mp3', kind: 'culture', title: 'lubu qawqaw 單簧竹口琴 I',
          hint: '旋律也能傳遞心意。', culture: 'T04' }
      ]
    },
    {
      id: 'CH02',
      no: '02',
      title: '共作之地',
      scene: 'field',
      next: null,
      tracks: [
        // 情境引入：田間風聲（10 秒，循環）＋收割聲（9 秒，第 12 秒疊入），共 30 秒
        { id: 'A02', src: 'assets/audio/a02_field_wind.mp3', kind: 'nature', title: '收穫時節的田間',
          loop: true, end: 30, fadeIn: 1,
          layers: [{ src: 'assets/audio/a03b_harvest.mp3', at: 12 }],
          hint: '在小米穗旁，聽見收穫時節的田間。', culture: null },
        { id: 'A13', src: 'assets/audio/a13_smbarux.mp3', kind: 'culture', title: 'uyas smbarux 還工歌',
          hint: '一起工作，彼此分擔勞力。', culture: 'T07' }
      ]
    },
    { id: 'CH03', no: '03', locked: true },
    { id: 'CH04', no: '04', locked: true },
    { id: 'CH05', no: '05', locked: true },
    { id: 'CH06', no: '06', locked: true }
  ],

  culture: {
    T03: {
      performers: 'Ipay Lais（劉秋心）、Dakis Nokan（田明輝）',
      year: 2012,
      source: '《賽德克的音樂故事》書頁 p.11',
      text: '從這個山頭到那個山頭，賽德克人以高昂的歌調呼喚彼此。每逢農忙、打獵、出征或提親，同一個 Gaya 的族人聽到熟悉的曲調，便會聚集在一起，分擔勞苦、共享歡樂。'
    },
    T04: {
      performers: 'Tadaw Rulung（李清山）',
      year: 1991,
      source: '《賽德克的音樂故事》書頁 p.12',
      text: '在賽德克部落，口簧琴的演奏是一種愛情的暗示。含蓄的族人不善用言語表達愛慕，便以口簧琴的旋律向對方傳遞心意。'
    },
    T07: {
      performers: 'Tomi Rawa 等',
      year: 2006,
      source: '《賽德克的音樂故事》書頁 p.16',
      text: '「小米成熟了，來還工囉！」收穫季節，同一個 Gaya 祭團的族人會彼此還工（或稱換工），你幫我、我幫你，輪流到各家田裡收割。歌中是婦女們呼喚彼此到田裡碰面。'
    }
  },

  // 地圖節點中心座標（1920×1080）
  nodes: [[400, 360], [960, 300], [1500, 390], [1540, 740], [960, 815], [400, 740]]
};
