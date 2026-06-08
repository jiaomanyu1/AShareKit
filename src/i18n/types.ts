export type AppLocale = "zh-CN" | "en-US";

export type MessageTree = {
  [key: string]: string | MessageTree;
};
