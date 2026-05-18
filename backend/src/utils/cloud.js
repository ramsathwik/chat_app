import { v2 as cloudinary } from "cloudinary";
import fs from "fs";
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const uploadOnCloudinary = async (localFilePath) => {
  if (!localFilePath) {
    return null;
  }
  try {
    const response = await cloudinary.uploader.upload(localFilePath, {
      resource_type: "auto",
    });
    console.log("file uploaded on cloudinary url is ", response.url);
    fs.unlinkSync(localFilePath);
    return response;
  } catch (err) {
    console.log("something went wrong while uploading the file ", err);
    fs.unlinkSync(localFilePath);
    return null;
  }
};

const deleteFromCloudinary = async (publicId) => {
  try {
    const result = await cloudinary.uploader.destroy(publicId);
    console.log("successfully deleted from cloudinary", result);
  } catch (err) {
    console.log("error while deleting from cloudinary ", err);
  }
};

export { uploadOnCloudinary, deleteFromCloudinary };
