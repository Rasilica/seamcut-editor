// Only suggest short, literal edits. Skip quoted copy, including embedded titles.
export function polish(line:string){
  if(/["'“”‘’「」『』《》〈〉«»]/u.test(line.replace(/^Let['’]s /u,'')))return line
  return line
    .replace(/알아보도록 하겠습니다([.!]?)$/u,'알아볼게요$1')
    .replace(/^(Let['’]s) dive into the world of (?=\S)/u,'$1 explore ')
    .replace(/([할갈볼될올줄쓸낼둘살알릴들길칠울플출]) 수가 (있|없)(습니다|어요)([.!?]?)$/u,'$1 수 $2$3$4')
    .replace(/(^| )확인을 해 주세요([.!?]?)$/u,'$1확인해 주세요$2')
    .replace(/^In order to (?=[a-z])/u,'To ')
    .replace(/ in order to (?=[a-z])/gu,' to ')
}

export function sameNumbers(before:string,after:string){
  const numbers=(text:string)=>text.match(/[+−-]?\p{Nd}+(?:[.,:/-]\p{Nd}+)*[%％]?/gu)?.join('|')
  return numbers(before)===numbers(after)
}
