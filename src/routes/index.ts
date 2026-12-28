import { Router } from "express";
import { adminRouter } from "./admin.routes.js";
import { healthRouter } from "./health.routes.js";
import { serviceRouter } from "./service.routes.js";
import { userRouter } from "./user.routes.js";

export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use(userRouter);
apiRouter.use(serviceRouter);
apiRouter.use(adminRouter);
