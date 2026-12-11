import type { AbiParameter } from '../../services/solidityCompiler';

/** The key an ABI parameter's value is stored under: its name, or its position when unnamed. */
export function paramKey(param: AbiParameter, index: number) {
  return param.name || `arg${index}`;
}
