import { Router } from "express";
import { adminRouter } from "./admin.routes.js";
import { bookingRouter } from "./booking.routes.js";
import { dashboardRouter } from "./dashboard.routes.js";
import { healthRouter } from "./health.routes.js";
import { paymentRouter } from "./payment.routes.js";
import { serviceRouter } from "./service.routes.js";
import { userRouter } from "./user.routes.js";

export const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use(userRouter);
apiRouter.use(serviceRouter);
apiRouter.use(bookingRouter);
apiRouter.use(paymentRouter);
apiRouter.use(dashboardRouter);
apiRouter.use(adminRouter);
