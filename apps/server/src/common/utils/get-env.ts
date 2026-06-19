export const getEnvironment = (key: string, defaultValue?: string) => {
  const value = process.env[key];

  if (value === undefined) {
    if (defaultValue !== undefined) return defaultValue;
    throw new Error(`Enviroment variable ${key} is not defined`);
  }

  return value;
};
