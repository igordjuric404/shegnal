import { Types } from "mongoose";

import {
  AddDeviceDto,
  EditDeviceDto,
} from "../common/interfaces/device.interface";
import { NotFoundException } from "../common/utils/catch-error";
import DeviceModel from "../database/models/device.model";
import LocationModel from "../database/models/location.model";
import SessionModel from "../database/models/session.model";
import UserModel from "../database/models/user.model";
import { localAuthStore, shouldUseLocalAuthStore } from "./localAuthStore";

export class DeviceService {
  public async addDevice({
    deviceId,
    deviceName,
    deviceIcon,
    deviceOS,
    deviceManufacturer,
    deviceModel,
    isTracking,
    devicePreferences: { pushNotification },
    userId,
  }: AddDeviceDto) {
    if (shouldUseLocalAuthStore()) {
      const { isNew, device } = await localAuthStore.addDevice({
        userId,
        deviceId,
        deviceName,
        deviceIcon,
        deviceOS,
        deviceManufacturer,
        deviceModel,
        isTracking,
        devicePreferences: { pushNotification },
      });

      return {
        isNew,
        message: isNew
          ? "Device successfully added"
          : "This device is already registered",
        device,
      };
    }

    const user = await UserModel.findById(userId);
    if (!user) throw new NotFoundException("User not found");

    const existingDevice = await DeviceModel.findOne({
      userId,
      deviceId,
    });

    if (existingDevice) {
      return {
        isNew: false,
        message: "This device is already registered",
        device: existingDevice,
      };
    }

    const device = await DeviceModel.create({
      userId,
      deviceId,
      deviceName,
      deviceIcon,
      deviceOS,
      deviceManufacturer,
      deviceModel,
      isTracking,
      devicePreferences: {
        pushNotification,
      },
    });

    user.devices.push(device._id as Types.ObjectId);
    await user.save();

    return {
      isNew: true,
      message: "Device successfully added",
      device,
    };
  }

  public async getDevice(userId: string, deviceId: string) {
    if (shouldUseLocalAuthStore()) {
      const user = await localAuthStore.findUserById(userId);
      if (!user) throw new NotFoundException(`User not found`);

      const existingDevice = await localAuthStore.findDevice(userId, deviceId);
      if (!existingDevice) throw new NotFoundException("Device not found");

      return {
        message: "Device retrieved successfully",
        device: existingDevice,
      };
    }

    const user = await UserModel.findById(userId).lean();
    if (!user) throw new NotFoundException(`User not found`);

    const existingDevice = await DeviceModel.findOne({
      userId,
      deviceId,
    }).lean();
    if (!existingDevice) throw new NotFoundException("Device not found");

    return {
      message: "Device retrieved successfully",
      device: existingDevice,
    };
  }

  public async editDeviceInfo({
    deviceName,
    deviceIcon,
    deviceId,
    userId,
  }: EditDeviceDto) {
    if (shouldUseLocalAuthStore()) {
      const user = await localAuthStore.findUserById(userId);
      if (!user) throw new NotFoundException("User not found");

      const existingDevice = await localAuthStore.updateDevice(
        userId,
        deviceId,
        { deviceName, deviceIcon },
      );
      if (!existingDevice) {
        throw new NotFoundException("Device not found");
      }

      return {
        message: "Device updated successfully",
        device: existingDevice,
      };
    }

    const user = await UserModel.findById(userId);
    if (!user) throw new NotFoundException("User not found");

    const existingDevice = await DeviceModel.findOneAndUpdate(
      { userId, deviceId },
      { $set: { deviceName, deviceIcon } },
      { new: true, runValidators: true },
    ).lean();

    if (!existingDevice) {
      throw new NotFoundException("Device not found");
    }

    return {
      message: "Device updated successfully",
      device: existingDevice,
    };
  }

  public async getAllDevices(userId: string) {
    if (shouldUseLocalAuthStore()) {
      const user = await localAuthStore.findUserById(userId);
      if (!user) {
        throw new NotFoundException(`User not found`);
      }

      return {
        message: "Devices retrieved successfully",
        devices: await localAuthStore.listDevicesForUser(userId),
      };
    }

    const user = await UserModel.findById(userId).lean();
    if (!user) {
      throw new NotFoundException(`User not found`);
    }

    const devices = await DeviceModel.find({ userId }).lean();

    return {
      message: "Devices retrieved successfully",
      devices,
    };
  }

  public async deleteDevice(userId: string, deviceId: string) {
    if (shouldUseLocalAuthStore()) {
      const user = await localAuthStore.findUserById(userId);
      if (!user) {
        throw new NotFoundException(`User not found`);
      }

      const existingDevice = await localAuthStore.deleteDevice(
        userId,
        deviceId,
      );
      if (!existingDevice) {
        throw new NotFoundException("Device not found");
      }

      return {
        message: "Device deleted successfully",
      };
    }

    const user = await UserModel.findById(userId);
    if (!user) {
      throw new NotFoundException(`User not found`);
    }

    const existingDevice = await DeviceModel.findOneAndDelete({
      userId,
      deviceId,
    }).lean();

    if (!existingDevice) {
      throw new NotFoundException("Device not found");
    }

    if (existingDevice._id) {
      user.devices = user.devices.filter(
        (id) => id.toString() !== existingDevice._id.toString(),
      );
      await user.save();
    }

    await SessionModel.deleteMany({
      userId,
      deviceId,
      clientApp: "mobile",
    });

    await LocationModel.deleteMany({
      userId,
      deviceId,
    });

    return {
      message: "Device deleted successfully",
    };
  }

  public async updateDeviceNotificationPreferences(
    userId: string,
    deviceId: string,
  ) {
    if (shouldUseLocalAuthStore()) {
      const user = await localAuthStore.findUserById(userId);
      if (!user) {
        throw new NotFoundException(`User not found`);
      }

      const existingDevice = await localAuthStore.toggleDevicePushPreference(
        userId,
        deviceId,
      );
      if (!existingDevice) throw new NotFoundException("Device not found");

      return {
        message: "Device notification preferences updated successfully",
      };
    }

    const user = await UserModel.findById(userId);
    if (!user) {
      throw new NotFoundException(`User not found`);
    }

    const existingDevice = await DeviceModel.findOne({ userId, deviceId });
    if (!existingDevice) throw new NotFoundException("Device not found");

    existingDevice.devicePreferences.pushNotification =
      !existingDevice.devicePreferences.pushNotification;

    await existingDevice.save();

    return {
      message: "Device notification preferences updated successfully",
    };
  }
}
