const userRepository = require('../repositories/userRepository');
const crypto = require('crypto');
const { OAuth2Client } = require('google-auth-library');
const Log = require('../models/Log');
const User = require('../models/User');
const config = require('../config/env');

const googleClient = new OAuth2Client();

class AuthService {
  async register(userData) {
    // Check if user already exists
    const existingUser = await userRepository.findByEmail(userData.email);
    if (existingUser) {
      const error = new Error('Email already registered');
      error.statusCode = 400;
      throw error;
    }

    const user = await userRepository.create(userData);
    const token = user.getSignedJwtToken();

    // Log action
    await Log.create({ action: 'USER_REGISTER', performedBy: user._id });

    return {
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        profilePicture: user.profilePicture,
      },
      token,
    };
  }

  async login(email, password) {
    const user = await userRepository.findByEmail(email);

    if (!user) {
      const error = new Error('Invalid credentials');
      error.statusCode = 401;
      throw error;
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      const error = new Error('Invalid credentials');
      error.statusCode = 401;
      throw error;
    }

    const token = user.getSignedJwtToken();

    await Log.create({ action: 'USER_LOGIN', performedBy: user._id });

    return {
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        phone: user.phone,
        address: user.address,
        profilePicture: user.profilePicture,
        preferredState: user.preferredState,
        preferredStores: user.preferredStores,
        businessLocation: user.businessLocation,
      },
      token,
    };
  }

  /**
   * Sign in (or sign up) with a Google ID token from the app's Google sign-in.
   * The token is checked with Google: signature, expiry, issuer, and that it was
   * issued for our Web client ID (GOOGLE_WEB_CLIENT_ID). An existing account with
   * the same, Google-verified e-mail is linked rather than duplicated.
   */
  async googleSignIn(idToken) {
    const clientId = config.GOOGLE_WEB_CLIENT_ID;
    if (!clientId) {
      const error = new Error('Google sign-in is not set up on the server yet');
      error.statusCode = 503;
      throw error;
    }
    if (!idToken) {
      const error = new Error('Google sign-in failed');
      error.statusCode = 400;
      throw error;
    }
    let payload;
    try {
      const ticket = await googleClient.verifyIdToken({ idToken, audience: clientId });
      payload = ticket.getPayload();
    } catch {
      const error = new Error('Google sign-in failed');
      error.statusCode = 401;
      throw error;
    }
    if (!payload?.sub || !payload.email || !payload.email_verified) {
      const error = new Error('Google sign-in failed');
      error.statusCode = 401;
      throw error;
    }

    const email = payload.email.toLowerCase();
    let user = await User.findOne({ googleId: payload.sub });
    let created = false;
    if (!user) {
      user = await User.findOne({ email });
      if (user) {
        user.googleId = payload.sub;
        if (!user.profilePicture && payload.picture) user.profilePicture = payload.picture;
        await user.save();
      } else {
        user = await User.create({
          fullName: (payload.name || email.split('@')[0]).slice(0, 50),
          email,
          googleId: payload.sub,
          profilePicture: payload.picture || '',
          // never used: Google accounts sign in with Google
          password: crypto.randomBytes(24).toString('hex'),
        });
        created = true;
      }
    }

    await Log.create({ action: created ? 'USER_REGISTER' : 'USER_LOGIN', performedBy: user._id });
    return {
      user: {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        phone: user.phone,
        address: user.address,
        profilePicture: user.profilePicture,
        preferredState: user.preferredState,
        preferredStores: user.preferredStores,
        businessLocation: user.businessLocation,
      },
      token: user.getSignedJwtToken(),
    };
  }

  async getMe(userId) {
    const user = await userRepository.findById(userId);
    if (!user) {
      const error = new Error('User not found');
      error.statusCode = 404;
      throw error;
    }
    return user;
  }

  async updateProfile(userId, updateData) {
    // Prevent password update through this method
    delete updateData.password;
    delete updateData.role;

    // Business location: only accept a well-formed GeoJSON point, otherwise drop it
    if (Object.prototype.hasOwnProperty.call(updateData, 'businessLocation')) {
      const bl = updateData.businessLocation;
      const coords = bl && bl.coordinates;
      const valid =
        Array.isArray(coords) &&
        coords.length === 2 &&
        coords.every((n) => typeof n === 'number' && !Number.isNaN(n)) &&
        !(coords[0] === 0 && coords[1] === 0);
      if (valid) {
        updateData.businessLocation = {
          type: 'Point',
          coordinates: [coords[0], coords[1]],
          label: typeof bl.label === 'string' ? bl.label : undefined,
        };
      } else {
        delete updateData.businessLocation;
      }
    }

    const user = await userRepository.update(userId, updateData);
    if (!user) {
      const error = new Error('User not found');
      error.statusCode = 404;
      throw error;
    }

    await Log.create({ action: 'PROFILE_UPDATE', performedBy: userId });
    return user;
  }

  async changePassword(userId, currentPassword, newPassword) {
    const user = await userRepository.findByEmail(
      (await userRepository.findById(userId)).email
    );

    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
      const error = new Error('Current password is incorrect');
      error.statusCode = 400;
      throw error;
    }

    user.password = newPassword;
    await user.save();

    await Log.create({ action: 'PASSWORD_CHANGE', performedBy: userId });
    return { message: 'Password updated successfully' };
  }
}

module.exports = new AuthService();
