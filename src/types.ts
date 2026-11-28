import { Timestamp } from 'firebase/firestore';

export const BOOTSTRAP_ADMIN_EMAIL = 'carlosgabriel00007@gmail.com';

export type AllowMessagesFrom = 'everyone' | 'friends';
export type UserRole = 'member' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type VisibilityScope = 'club' | 'friends';
export type StoryBgTheme = 'electric' | 'chrome' | 'midnight' | 'prism';
export type FriendshipStatus = 'pending' | 'accepted' | 'blocked';
export type NotificationType = 'like' | 'comment' | 'friend_request' | 'friend_accept' | 'message' | 'star' | 'system';

export interface UserPublic {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  coverUrl: string;
  moodText?: string;
  isPrivate: boolean;
  showFriendsList: boolean;
  allowMessagesFrom: AllowMessagesFrom;
  role: UserRole;
  status: UserStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserPrivate {
  uid: string;
  email: string;
  inviteCodeUsed: string;
  notifyLikes: boolean;
  notifyComments: boolean;
  notifyMessages: boolean;
  notifyFriends: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface InviteCode {
  code: string;
  note: string;
  createdByUid: string;
  createdByName: string;
  status: 'active' | 'used' | 'revoked';
  usedByUid: string;
  createdAt?: Timestamp;
  usedAt?: Timestamp;
}

export interface ClubConfig {
  clubName: string;
  announcement: string;
  allowMemberPosts: boolean;
  updatedByUid: string;
  updatedAt?: Timestamp;
}

export interface Post {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatarUrl: string;
  text: string;
  imageUrl: string;
  visibility: VisibilityScope;
  friendUids: string[];
  pollQuestion?: string;
  pollOptions?: string[];
  pollCounts?: number[];
  likesCount: number;
  commentsCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatarUrl: string;
  text: string;
  createdAt?: Timestamp;
}

export interface Story {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatarUrl: string;
  caption: string;
  mediaUrl: string;
  bgTheme: StoryBgTheme;
  visibility: VisibilityScope;
  friendUids: string[];
  viewsCount: number;
  createdAt?: Timestamp;
  expiresAt?: Timestamp;
}

export interface StoryView {
  uid: string;
  authorId: string;
  userName: string;
  viewedAt?: Timestamp;
}

export interface Friendship {
  id: string;
  users: [string, string];
  requesterId: string;
  recipientId: string;
  status: FriendshipStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Conversation {
  id: string;
  participants: [string, string];
  lastMessageText: string;
  lastMessageSenderId: string;
  unreadBy: string[];
  lastMessageAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  senderId: string;
  participants: [string, string];
  text: string;
  imageUrl: string;
  createdAt?: Timestamp;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string;
  actorName: string;
  actorAvatarUrl: string;
  type: NotificationType;
  targetId: string;
  previewText: string;
  read: boolean;
  createdAt?: Timestamp;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  targetType: 'post' | 'user';
  targetId: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ActiveTab = 'feed' | 'explore' | 'games' | 'messages' | 'notifications' | 'profile' | 'admin';
