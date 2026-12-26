import {readFileSync} from 'node:fs'
import {library} from './data.mjs'
import {build,evaluate,sweep} from './engine.mjs'

try {
  const [dataset,config]=process.argv.slice(2)
  const read=path=>JSON.parse(readFileSync(path,'utf8'))
  const data=dataset?read(dataset):library
  const options=config?read(config):{}
  const index=build(data)
  const report={...evaluate(index,options),sweep:sweep(index,options)}
  if(options.minimum !== undefined) {
    if(!Number.isFinite(options.minimum)||options.minimum<0||options.minimum>1) throw Error('Invalid minimum')
    if(report.scores.fusion.ndcg<options.minimum) process.exitCode=1
  }
  console.log(JSON.stringify(report,null,2))
} catch(e) {
  console.error(e.message)
  process.exitCode=2
}
