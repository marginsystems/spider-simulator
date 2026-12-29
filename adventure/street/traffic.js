import {crowd} from './remix.config.js'

// Metres along a repeating street. The same time function drives the skin,
// collisions and future landing markers.
export const streetLength=15.42
export const wrap=x=>x-streetLength*Math.floor(x/streetLength+.5)
const tau=2*Math.PI
export function itinerary(lane,j,size){
 const id=lane*6+j
 const speed=1.276478*(crowd.slowest+((lane*7)%9)*crowd.laneSpread)
 const stride=1.276478*size
 const sign=lane%2?1:-1
 const start=j*2.57+(lane*1.73+.22)%2.57
 const station=start+stride*(1.1+((id*47)%97)/13)
 const waits=id%4===1||id%7===3
 return {lane,sign,speed,stride,start,station,period:stride*(7+id%5),
   depth:waits?.57:.15+(id%6)*.064,phase:(id*.371+.14)%1,
   z:-crowd.lanes[lane]}
}
export function travel(a,time){
 const nominal=a.start+time*a.speed
 const {period}=a
 const delta=nominal-a.station
 const offset=delta-period*Math.round(delta/period)
 const moved=Math.abs(offset)
 const wave=tau*moved/period
 const drift=.18*Math.sin(wave*2)+.066*Math.sin(3*wave)
 const eased=nominal-offset+Math.sign(offset)*(moved+drift*a.depth*1.45)
 // Bounded deviations in distance keep cadence, foot contacts and forecasts
 // in sync.
 const phase=a.phase*tau, beat=tau*(eased-a.station)/a.stride
 const variation=.012*Math.sin(.84*beat+phase)+.008*Math.sin(1.39*beat-phase)
 return eased+variation
}
export function pathZ(a,distance){
 return a.z+.044*Math.sin(distance*.92+a.phase*tau)
}
export function strides(a,distance){
 return (distance-a.station)/a.stride+a.phase
}
