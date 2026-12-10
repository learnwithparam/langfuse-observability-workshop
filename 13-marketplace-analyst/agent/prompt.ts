// Puts values into a prompt file's {{name}} slots. A slot with no value is an error, never left blank.
export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    const value = values[name];
    if (value === undefined) throw new Error(`The prompt needs a value for {{${name}}}.`);
    return value;
  });
}

// The name a call carries in its trace.
export const traced = (name: string) => ({ functionId: `marketplace-analyst-${name}` });
