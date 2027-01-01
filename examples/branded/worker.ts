import { createIdpWorker } from "sst-idp/worker";
import config from "./idp.config.js";

export default createIdpWorker(config);
