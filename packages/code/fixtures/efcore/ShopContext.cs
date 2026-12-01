using Microsoft.EntityFrameworkCore;

namespace Shop.Data;

public class ShopContext : DbContext
{
    public ShopContext(DbContextOptions<ShopContext> options) : base(options) { }

    public DbSet<Customer> Customers { get; set; } = null!;
    public DbSet<Order> Orders { get; set; } = null!;
    public DbSet<OrderLine> OrderLines => Set<OrderLine>();
    public DbSet<Product> Products { get; set; } = null!;
    public DbSet<Category> Categories { get; set; } = null!;

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<OrderLine>().HasKey(l => new { l.OrderId, l.ProductId });

        modelBuilder.Entity<OrderLine>(entity =>
        {
            entity.HasOne(l => l.Order)
                .WithMany(o => o.Lines)
                .HasForeignKey(l => l.OrderId)
                .IsRequired();
            entity.HasOne(l => l.Product)
                .WithMany()
                .HasForeignKey(l => l.ProductId);
        });

        modelBuilder.Entity<Customer>()
            .Property(c => c.Email)
            .HasMaxLength(200);

        modelBuilder.Entity<Category>().ToTable("categories");
        modelBuilder.Entity<Category>().HasMany(c => c.Products).WithOne(p => p.Category).HasForeignKey(p => p.CategoryId);

        modelBuilder.Entity<Order>().HasData(new Order { OrderId = 1 });
        modelBuilder.Entity<Customer>().HasIndex(c => c.Email).HasFilter("[Email] IS NOT NULL");
    }
}
