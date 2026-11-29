/** Errors in one action.yml's text, each `<label>:<line>: <message>`; [] when GitHub would load it. */
export function checkActionYml(text: string, label?: string): string[];
/** checkActionYml on a file. */
export function checkActionYmlFile(path: string, label?: string): string[];
