import { relative } from 'node:path'

// Private companion to TAP. Never copy test names or diagnostics into public artifacts.
export default async function* cases(source) {
  for await (const { type, data } of source) {
    if (type === 'test:pass' || type === 'test:fail') {
      const passed = type === 'test:pass' && !data.skip && !data.todo
      yield JSON.stringify({ file: relative('.', data.file), title: data.name, passed }) + '\n'
    }
  }
}
