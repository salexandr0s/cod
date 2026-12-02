declare module "*.css";

declare module "*.png" {
  const resource: number;
  export default resource;
}
