import type { ContractDetail, ContractListItem } from "@gopark/contracts";
import type { CreateContractDto } from "../../modules/contracts/dto/create-contract.dto.js";
import type { UpdateContractDto } from "../../modules/contracts/dto/update-contract.dto.js";

export type CreateContractRecord = CreateContractDto & { createdByUserId?: string | null; createdByName?: string | null };

export interface ContractRepository {
  list(): Promise<ContractListItem[]>;
  listByCompany(companyName: string): Promise<ContractListItem[]>;
  getNumbersByIds?(ids: string[]): Promise<Record<string, string>>;
  getById(contractId: string): Promise<ContractDetail | null>;
  getActiveByDriver(driverId: string): Promise<ContractDetail | null>;
  getPreviousIssuedAmountByCar(carId: string, beforeContractId?: string): Promise<number | null>;
  getNextNumber(): Promise<string>;
  create(input: CreateContractRecord): Promise<ContractListItem>;
  update(contractId: string, input: UpdateContractDto): Promise<ContractDetail | null>;
  updateStatus(contractId: string, status: ContractListItem["status"]): Promise<ContractDetail | null>;
}
