import {Module} from "@nestjs/common";
import {OperationalStatusController} from "./operational-status.controller.js";
import {OperationalStatusService} from "./operational-status.service.js";
@Module({controllers:[OperationalStatusController],providers:[OperationalStatusService]})
export class OperationalStatusModule{}
