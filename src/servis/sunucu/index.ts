import type { Servis } from '../tipler';
import { bugun } from './bugun';
import { giris } from './giris';
import { hafta } from './hafta';
import { hatirlatma } from './hatirlatma';
import { karne } from './karne';
import { kitap } from './kitap';
import { kamp } from './kamp';
import { koc } from './koc';
import { mesaj } from './mesaj';
import { program } from './program';
import { randevu } from './randevu';
import { sinav } from './sinav';
import { toplu } from './toplu';
import { veli } from './veli';
import { yoklama } from './yoklama';
import { yonetim } from './yonetim';

export const sunucuServisi: Servis = { ...giris, ...bugun, ...hafta, ...program, ...sinav, ...karne, ...veli, ...randevu, ...yoklama, ...mesaj, ...koc, ...hatirlatma, ...toplu, ...kitap, ...kamp, ...yonetim };
