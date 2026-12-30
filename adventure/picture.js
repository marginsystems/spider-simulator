import {FileLoader, Texture, TextureLoader} from 'three'
import {LOOK} from '../src/phone.js'

// A picture for the way down. The browser unpacks it beside the game: one that
// is only unpacked on its way to the graphics card holds everything up for as
// long as that takes. A phone gets it at half the size, a quarter of the memory.
// `flip` turns it upside down like any texture of three.js, `size` is what it has to have,
// `whole` keeps it at full size and `into` is a texture that waits for it.
const agent=typeof navigator==='undefined'?'':navigator.userAgent
// The same browsers three.js leaves out, because their ImageBitmap ignores the options.
const old=/^((?!chrome|android).)*safari/i.test(agent)&&Number(agent.match(/Version\/(\d+)/)?.[1]??0)<17||
  Number(agent.match(/Firefox\/(\d+)/)?.[1]??98)<98

export async function picture(url,{flip=false,size=null,whole=false,into=new Texture(),tally}={}){
  const file=await new FileLoader().setResponseType('blob').loadAsync(url,tally?.(url))
  if(typeof createImageBitmap!=='undefined'&&!old)try {
    return await unpacked(file,flip,size,whole,into)
  } catch(e){console.info('Unpacked in place instead:',e.message)}
  const from=URL.createObjectURL(file)
  try {
    const {image}=await new TextureLoader().loadAsync(from)
    check(image,size)
    return Object.assign(into,{image:LOOK.from&&!whole?halved(image):image,flipY:flip,needsUpdate:true})
  } finally {URL.revokeObjectURL(from)}
}
function check({width,height},size){
  if(size&&(width!==size[0]||height!==size[1]))throw new Error('Expected a picture of '+size.join(' by '))
}
function halved(image){
  const small=document.createElement('canvas')
  small.width=image.width/2;small.height=image.height/2
  const g=small.getContext('2d')
  g.imageSmoothingQuality='high'
  g.drawImage(image,0,0,small.width,small.height)
  return small
}
async function unpacked(file,flip,size,whole,texture){
  const how={imageOrientation:flip?'flipY':'none',premultiplyAlpha:'none',colorSpaceConversion:'none'}
  let image=await createImageBitmap(file,how)
  try {
    check(image,size)
    if(LOOK.from&&!whole){
      const {width,height}=image,full=image
      image=await createImageBitmap(full,{...how,imageOrientation:'none',resizeWidth:width/2,resizeHeight:height/2,resizeQuality:'high'})
      full.close()
    }
  } catch(e){image.close();throw e}
  Object.assign(texture,{image,flipY:false,needsUpdate:true})
  // Once it is on the graphics card, a computer keeps only the file. That is
  // unpacked again if the card ever loses it.
  if(!LOOK.from)texture.userData.sent=()=>{
    const still=new Image(),from=URL.createObjectURL(file)
    still.onload=()=>{
      URL.revokeObjectURL(from)
      if(texture.image!==image)return
      texture.image=still;texture.flipY=flip
      image.close()
    }
    still.src=from
  }
  return texture
}
