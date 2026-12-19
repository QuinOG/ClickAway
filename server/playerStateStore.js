import pool, { findUserProgressByUserId } from "./playerMysqlDatabase.js"
import {
  getCatalogItemById,
  getMappedShopItemById,
} from "./serverShopCatalogIdMappings.js"

export class PlayerStateError extends Error {
  constructor(status, message) {
    super(message)
    this.name = "PlayerStateError"
    this.status = status
  }
}

// The purchase or equip has already committed. If reading progress back fails,
// report success with no progress (the client refetches) rather than an error
// for an action that went through.
async function readProgressAfterCommit(userId) {
  try {
    return await findUserProgressByUserId(userId)
  } catch (error) {
    console.error("Shop action saved, but reading progress failed:", error)
    return null
  }
}

function buildPlayerProgressResponse(user, progress = {}) {
  return {
    user: {
      id: user?.id,
      username: String(user?.username || "Player"),
      role: String(user?.role || "player"),
    },
    progress,
  }
}

function resolveMappedItemOrThrow(itemId) {
  const mappedItem = getMappedShopItemById(itemId)
  const catalogItem = getCatalogItemById(itemId)

  if (!mappedItem || !catalogItem) {
    throw new PlayerStateError(400, "Unknown itemId.")
  }

  return {
    ...mappedItem,
    catalogItem,
  }
}

export function createPlayerStateStore() {
  return {
    async getPlayerState({ user }) {
      const progress = await findUserProgressByUserId(user.id)
      return buildPlayerProgressResponse(user, progress)
    },

    async purchaseItem({ user, itemId }) {
      const mappedItem = resolveMappedItemOrThrow(itemId)
      if (mappedItem.catalogItem.achievementId) {
        throw new PlayerStateError(400, "Earn this cosmetic through Achievements.")
      }
      if (mappedItem.builtIn) {
        throw new PlayerStateError(400, "Built-in items cannot be purchased.")
      }

      const connection = await pool.getConnection()

      try {
        await connection.beginTransaction()

        const [userRows] = await connection.query(
          `SELECT id, coins
           FROM users
           WHERE id = ?
           LIMIT 1 FOR UPDATE`,
          [user.id]
        )

        if (userRows.length === 0) {
          throw new PlayerStateError(404, "Player state was not found.")
        }

        const [ownedRows] = await connection.query(
          `SELECT 1
           FROM user_collection
           WHERE user_id = ? AND item_type = ? AND item_id = ?
           LIMIT 1`,
          [user.id, mappedItem.collectionType, mappedItem.dbItemId]
        )

        if (ownedRows.length > 0) {
          throw new PlayerStateError(409, "Item is already owned.")
        }

        if ((Number(userRows[0].coins) || 0) < mappedItem.cost) {
          throw new PlayerStateError(400, "Not enough coins.")
        }

        await connection.execute(
          "INSERT INTO user_collection (user_id, item_type, item_id) VALUES (?, ?, ?)",
          [user.id, mappedItem.collectionType, mappedItem.dbItemId]
        )
        await connection.execute(
          "UPDATE users SET coins = coins - ? WHERE id = ?",
          [mappedItem.cost, user.id]
        )

        await connection.commit()
      } catch (error) {
        await connection.rollback()
        throw error
      } finally {
        connection.release()
      }

      return buildPlayerProgressResponse(user, await readProgressAfterCommit(user.id))
    },

    async equipItem({ user, itemId }) {
      const mappedItem = resolveMappedItemOrThrow(itemId)
      const connection = await pool.getConnection()

      try {
        await connection.beginTransaction()

        const [userRows] = await connection.query(
          `SELECT id
           FROM users
           WHERE id = ?
           LIMIT 1 FOR UPDATE`,
          [user.id]
        )

        if (userRows.length === 0) {
          throw new PlayerStateError(404, "Player state was not found.")
        }

        const achievementId = mappedItem.catalogItem.achievementId
        if (achievementId) {
          const [earned] = await connection.query(
            "SELECT 1 FROM user_achievement_progress WHERE user_id = ? AND achievement_id = ? LIMIT 1",
            [user.id, achievementId]
          )
          if (!earned.length) throw new PlayerStateError(403, "Achievement not earned yet.")
        } else if (!mappedItem.builtIn) {
          const [ownedRows] = await connection.query(
            `SELECT 1
             FROM user_collection
             WHERE user_id = ? AND item_type = ? AND item_id = ?
             LIMIT 1`,
            [user.id, mappedItem.collectionType, mappedItem.dbItemId]
          )

          if (ownedRows.length === 0) {
            throw new PlayerStateError(403, "Item must be owned before it can be equipped.")
          }
        }

        await connection.query(
          `UPDATE users
           SET ${mappedItem.currentUserColumn} = ?
           WHERE id = ?`,
          [mappedItem.dbItemId, user.id]
        )

        await connection.commit()
      } catch (error) {
        await connection.rollback()
        throw error
      } finally {
        connection.release()
      }

      return buildPlayerProgressResponse(user, await readProgressAfterCommit(user.id))
    },
  }
}
