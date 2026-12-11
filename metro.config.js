const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// admin_app es un proyecto aparte, con su propio node_modules: este Metro no lo mira
const adminApp = require('path').join(__dirname, 'admin_app').replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
config.resolver.blockList = [config.resolver.blockList, new RegExp(`^${adminApp}[\\\\/].*`)].flat().filter(Boolean);

module.exports = withNativeWind(config, { input: './global.css' });
