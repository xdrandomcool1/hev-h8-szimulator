// Minőségszintek egy helyen. Alap: 'high', ez tartja a 60 FPS-t a célgépen (M1 Pro, 14 mag, 2592×1676). URL: ?q=low|medium|high
export type QualityName = 'low' | 'medium' | 'high';
export interface Quality {
  name: QualityName; /** képpontarány felső határa */ dpr: number; /** MSAA-minták */ samples: number;
  /** árnyéktérkép mérete fokozatonként, képpont */ shadow: [number, number, number]; /** fokozatok hossza a szemtől, m */ cascades: [number, number, number]; /** a távoli fokozat ennyi képkockánként frissül */ farEvery: number;
  /** darabok betöltési sugara, m */ radius: number; /** valódi fényt adó lámpák száma éjjel */ lamps: number; /** környezeti takarás (fél felbontású GTAO) */ ao: boolean; /** ragyogás éjjel */ bloom: boolean; clouds: boolean;
}
export const QUALITY: Record<QualityName, Quality> = {
  low: { name: 'low', dpr: 1, samples: 2, shadow: [1024, 1024, 1024], cascades: [10, 50, 220], farEvery: 8, radius: 1800, lamps: 2, ao: false, bloom: false, clouds: true },
  medium: { name: 'medium', dpr: 1.25, samples: 4, shadow: [2048, 1536, 1536], cascades: [11, 60, 320], farEvery: 6, radius: 2400, lamps: 6, ao: false, bloom: true, clouds: true },
  high: { name: 'high', dpr: 1.5, samples: 4, shadow: [2048, 2048, 2048], cascades: [12, 70, 400], farEvery: 4, radius: 3000, lamps: 8, ao: false, bloom: true, clouds: true },
};
