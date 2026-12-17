const sharp=require("E:/Deepseek/api/金铲铲助手/node_modules/sharp")
const fs=require('fs')
const svg=(w,h,c,label='铲奕局')=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${c}</svg>`
const at=(x,y,k,c)=>`<g transform="translate(${x} ${y}) scale(${k})">${c}</g>`
const rect=(x,y,w,h,r,c)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`
function spatula(dark=false,tile=false,mini=false){
 const teal=tile?'#FFFFFF':dark?'#37D6BB':'#008979'
 const gold=tile||dark?'#FFCA4B':'#FFB21A'
 const slot=(x,w)=>`M${x} 61a${w/2} ${w/2} 0 0 1 ${w} 0v17a${w/2} ${w/2} 0 0 1 -${w} 0Z`
 return `<path fill="${gold}" d="M24 9Q26 22 39 24Q26 26 24 39Q22 26 9 24Q22 22 24 9Z"/>
 <g transform="rotate(43 50 50)">
 <path fill="${teal}" fill-rule="evenodd" d="M44 52V32Q39 30 39 24V6A11 11 0 0 1 61 6V24Q61 30 56 32V52Z ${mini?'':'M46 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0Z'}"/>
 <path fill="${gold}" fill-rule="evenodd" d="M30 51Q31 45 38 45H62Q69 45 70 51L76 83Q78 92 69 92H31Q22 92 24 83Z ${mini?slot(45,10):slot(40,6)+slot(54,6)}"/>
 </g>`
}
const type=dark=>`<g transform="translate(6 0) skewX(-6)" fill="${dark?'#F5FFFD':'#132F33'}">
<path d="M12 5H25L22 14H39V25H17L13 31H1ZM8 33H38V44H29V52H40V63H29V76L36 72V83L17 94V63H4V52H17V44H8Z"/>
<path d="M58 4H73L77 14H96V25H42V14H62ZM46 29H59L64 42H73L78 29H92L86 42H96V54H58V62Q58 83 47 95L37 87Q45 77 45 59V42H51Z"/>
<g transform="translate(105)">
<path d="M39 4H54L59 13H94V24H69V46Q69 54 61 54H49L46 44H56V24H44Q44 49 26 57L17 49Q32 42 32 24H6V13H43Z"/>
<path d="M14 27L25 31L13 49L3 43ZM74 31L84 26L97 43L86 49Z"/>
<path d="M43 55H57L56 60H95V71H63Q72 81 97 84L91 96Q61 90 50 75Q38 91 9 96L3 85Q25 82 37 71H6V60H42Z"/>
</g>
<g transform="translate(210)">
<path fill-rule="evenodd" d="M12 7H91V38H25V44H94L92 80Q91 94 79 94H67L64 86H76Q79 83 79 79L80 55H25Q24 80 13 95L2 87Q12 71 12 46ZM25 18V27H78V18Z"/>
<path fill-rule="evenodd" d="M30 60H70V82H30ZM41 68V74H59V68Z"/>
</g></g>`
const logo=dark=>spatula(dark)+at(115,12,.76,type(dark))
const tile=mini=>rect(0,0,100,100,24,'#007E70')+at(7,7,.86,spatula(false,true,mini))
const board=svg(1080,580,rect(0,0,1080,580,0,'white')+at(184,87,2,logo(false))+rect(0,374,652,206,0,'#102B30')+at(116,418,1.18,logo(true))+rect(652,374,428,206,0,'#E6F6F2')+at(721,413,1.28,tile(false))+at(907,445,.64,spatula())+at(1000,461,.32,tile(true)))
async function save(name,data,sizes){
 fs.writeFileSync(name+'.svg',data)
 for(const width of sizes)await sharp(Buffer.from(data),{density:720}).resize(width).png().toFile(name+(width===sizes[0]?'':'-'+width)+'.png')
}
async function main(){
 await save('chanyiju',svg(356,100,logo(false)),[1780,712])
 await save('chanyiju-dark',svg(356,100,logo(true)),[1780,712])
 await save('symbol',svg(100,100,spatula()),[1024,256])
 await save('app-icon',svg(100,100,tile(false)),[512,192,180])
 await save('favicon',svg(100,100,tile(true)),[32,16,48])
 await sharp(Buffer.from(board),{density:144}).resize(1080).png().toFile('preview.png')
}
main()
